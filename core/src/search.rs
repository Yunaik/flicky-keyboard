use crate::touch::{Tap, TouchModel};
use crate::words::Words;
use std::sync::Weak;

#[derive(Debug, Clone, PartialEq)]
pub struct Candidate {
    pub word: String,
    /// The word in small letters.
    pub key: String,
    /// Sum of edit and distance costs; 0 is exactly what was typed.
    pub cost: f32,
    /// cost plus the rarity penalty; lower is better.
    pub score: f32,
}

pub const MAX_LETTERS: usize = 32;
/// More than a person sees, so that the previous word can bring up one of the later ones.
const MAX_CANDIDATES: usize = 16;
const BAND: usize = 3;
const DEPTHS: usize = MAX_LETTERS + BAND + 2;
const OMIT_APOSTROPHE: f32 = 0.1;
const DIGRAPH: f32 = 0.1;

/// The price of each kind of typing error, against the penalty for rare words.
#[derive(Clone, Copy)]
pub struct Weights {
    pub rarity: f32,
    pub omit: f32,
    pub omit_double: f32,
    pub insert: f32,
    pub insert_double: f32,
    pub transpose: f32,
    /// Added when an omission, insertion or swap changes the first letter.
    pub first: f32,
    pub missing_space: f32,
    /// Per squared key width between a tap and the middle of a key.
    pub distance: f32,
}

/// Prices for the two ways of typing. Taps in the middle of their keys mean the letters they hit; with loose taps the
/// pattern of the touches says more than the letters.
#[derive(Clone, Copy)]
pub struct Prices {
    pub precise: Weights,
    pub loose: Weights,
}

/// Looseness up to the first value is precise typing, from the second one it is loose typing.
const LOOSE_FROM: f32 = 0.06;
const LOOSE_FULLY: f32 = 0.14;

pub const PRICES: Prices = Prices {
    precise: Weights {
        rarity: 0.8,
        omit: 0.45,
        omit_double: 0.25,
        insert: 0.8,
        insert_double: 0.45,
        transpose: 0.35,
        first: 0.15,
        missing_space: 0.4,
        distance: 0.45,
    },
    loose: Weights {
        rarity: 1.1,
        omit: 0.6,
        omit_double: 0.4,
        insert: 0.8,
        insert_double: 0.6,
        transpose: 0.5,
        first: 0.15,
        missing_space: 0.6,
        distance: 0.2,
    },
};

impl Prices {
    fn at(&self, looseness: f32) -> Weights {
        let share = ((looseness - LOOSE_FROM) / (LOOSE_FULLY - LOOSE_FROM)).clamp(0.0, 1.0);
        let mix = |of: fn(&Weights) -> f32| of(&self.precise) + share * (of(&self.loose) - of(&self.precise));
        Weights {
            rarity: mix(|w| w.rarity),
            omit: mix(|w| w.omit),
            omit_double: mix(|w| w.omit_double),
            insert: mix(|w| w.insert),
            insert_double: mix(|w| w.insert_double),
            transpose: mix(|w| w.transpose),
            first: mix(|w| w.first),
            missing_space: mix(|w| w.missing_space),
            distance: mix(|w| w.distance),
        }
    }
}

const HIDDEN_FREQ: u8 = 1;
/// Both parts of a word pair must be this common.
const PAIR_FREQ: u8 = 100;
/// Two words that were both typed exactly can be this rare.
const TYPED_FREQ: u8 = 65;
/// How much better than a single word they must be, so that "independant" does not become "in dependant".
const TYPED_MARGIN: f32 = 0.4;
/// The largest cost of the typing errors in both words together.
const PAIR_COST: f32 = 1.32;
const NO_SYMBOL: u32 = u32::MAX;
/// The start of every trie path; it differs from NO_SYMBOL so that an unknown letter never matches it.
const START: u32 = u32::MAX - 1;

/// The largest total cost that still counts as the same intended word. Edit costs are multiples of
/// 0.05, so the limits sit between them and rounding cannot decide.
fn max_cost(length: usize) -> f32 {
    match length {
        0..=1 => 0.17,
        2 => 0.67,
        3..=4 => 1.02,
        5..=7 => 1.62,
        _ => 2.22,
    }
}

fn digraph_of(letter: char) -> Option<(char, char)> {
    match letter {
        'ß' => Some(('s', 's')),
        'ä' => Some(('a', 'e')),
        'ö' => Some(('o', 'e')),
        'ü' => Some(('u', 'e')),
        'œ' => Some(('o', 'e')),
        _ => None,
    }
}

struct SymbolRule {
    is_apostrophe: bool,
    digraph: Option<(u32, u32)>,
}

/// Weighted edit-distance search over the trie. rows[d][j] is the lowest cost of reading the first j
/// taps as the first d letters of the current trie path.
pub struct Searcher {
    prices: Prices,
    weights: Weights,
    /// How many candidates the current search keeps, and how common they must be.
    keep: usize,
    least_freq: u8,
    rules: Vec<SymbolRule>,
    rows: Box<[[f32; MAX_LETTERS + 1]; DEPTHS]>,
    path: [u32; DEPTHS],
    typed: [u32; MAX_LETTERS + 1],
    insert_costs: [f32; MAX_LETTERS + 1],
    costs: Vec<f32>,
    count: usize,
    max_cost: f32,
    worst_score: f32,
    found: Vec<Candidate>,
    /// Gone when nobody waits for the result any more.
    wanted: Weak<()>,
}

/// True for two different letters typed in the wrong order.
fn is_swapped((first, second): (u32, u32), code: u32, previous: u32) -> bool {
    first == code && second == previous && first != second
}

/// The cost of a swap whose first letter is code and whose second letter comes one level deeper.
fn open_swap((_, second): (u32, u32), code: u32, cost: f32) -> f32 {
    if second == code { cost } else { f32::INFINITY }
}

/// One letter alone must be a word.
fn can_be_part(word: &str) -> bool {
    word.chars().count() > 1 || matches!(word, "a" | "I")
}

fn spell_part(lexicon: &impl Words, key: &str) -> Option<String> {
    lexicon.lookup(key).filter(|word| can_be_part(word))
}

impl Searcher {
    pub fn new(lexicon: &impl Words, prices: Prices, wanted: Weak<()>) -> Self {
        let id = |letter| lexicon.symbol_id(letter).unwrap_or(NO_SYMBOL);
        let rules = lexicon.symbols().iter().map(|&letter| SymbolRule {
            is_apostrophe: letter == '\'',
            digraph: digraph_of(letter).map(|(a, b)| (id(a), id(b))),
        });
        Self {
            prices,
            weights: prices.precise,
            keep: MAX_CANDIDATES,
            least_freq: HIDDEN_FREQ + 1,
            rules: rules.collect(),
            rows: Box::new([[0.0; MAX_LETTERS + 1]; DEPTHS]),
            path: [START; DEPTHS],
            typed: [NO_SYMBOL; MAX_LETTERS + 1],
            insert_costs: [0.0; MAX_LETTERS + 1],
            costs: Vec::new(),
            count: 0,
            max_cost: 0.0,
            worst_score: f32::INFINITY,
            found: Vec::with_capacity(MAX_CANDIDATES + 1),
            wanted,
        }
    }

    pub fn search(&mut self, lexicon: &impl Words, touch: &TouchModel, taps: &[Tap]) -> Vec<Candidate> {
        if taps.is_empty() || taps.len() > MAX_LETTERS {
            return Vec::new();
        }
        self.weights = self.prices.at(touch.looseness(taps));
        (self.keep, self.least_freq) = (MAX_CANDIDATES, HIDDEN_FREQ + 1);
        let mut found = self.run(lexicon, touch, taps, f32::INFINITY);
        let best = found.first().map_or(f32::INFINITY, |best| best.score);
        (self.keep, self.least_freq) = (1, PAIR_FREQ);
        let typed = self.typed_pair(lexicon, taps, best);
        let limit = typed.as_ref().map_or(best, |pair| pair.score);
        if let Some(pair) = self.word_pair(lexicon, touch, taps, limit).or(typed) {
            found.insert(0, pair);
            found.truncate(MAX_CANDIDATES);
        }
        found
    }

    /// Finds the best words with a score below `limit`.
    fn run(&mut self, lexicon: &impl Words, touch: &TouchModel, taps: &[Tap], limit: f32) -> Vec<Candidate> {
        self.prepare(lexicon, touch, taps);
        self.worst_score = limit;
        self.visit_children(lexicon, 0, 0);
        std::mem::take(&mut self.found)
    }

    /// The best two words that were typed exactly with the space missing; single is the score of the best single word.
    fn typed_pair(&self, lexicon: &impl Words, taps: &[Tap], single: f32) -> Option<Candidate> {
        let typed: String = taps.iter().map(|tap| tap.letter).collect();
        let pair_at = |(at, _)| {
            let (first, second) = typed.split_at(at);
            let freq = lexicon.frequency(first).min(lexicon.frequency(second));
            let cost = self.weights.missing_space;
            let score = self.score(cost, freq);
            let word = format!("{} {}", spell_part(lexicon, first)?, spell_part(lexicon, second)?);
            let is_likely = freq >= TYPED_FREQ && score + TYPED_MARGIN < single;
            is_likely.then(|| Candidate { word, key: format!("{first} {second}"), cost, score })
        };
        typed.char_indices().filter_map(pair_at).min_by(|a, b| a.score.total_cmp(&b.score))
    }

    /// Reads the taps as two common words with the space missing, each with its own typing errors.
    fn word_pair(&mut self, lexicon: &impl Words, touch: &TouchModel, taps: &[Tap], limit: f32) -> Option<Candidate> {
        let limit = limit.min(self.score(PAIR_COST + self.weights.missing_space, PAIR_FREQ));
        let mut best: Option<Candidate> = None;
        for split in 1..taps.len() {
            // A pair costs at least as much as each of its words, so the limit also bounds the words.
            let room = best.as_ref().map_or(limit, |pair| pair.score) - self.weights.missing_space;
            let Some((first, first_freq)) = self.common_word(lexicon, touch, &taps[..split], room) else { continue };
            let Some((second, second_freq)) = self.common_word(lexicon, touch, &taps[split..], room - first.cost)
            else {
                continue;
            };
            let cost = first.cost + second.cost + self.weights.missing_space;
            let score = self.score(cost, first_freq.min(second_freq));
            if score < room + self.weights.missing_space {
                best = Some(Candidate {
                    word: format!("{} {}", first.word, second.word),
                    key: format!("{} {}", first.key, second.key),
                    cost,
                    score,
                });
            }
        }
        best
    }

    /// The best word for a part of the taps.
    fn common_word(
        &mut self,
        lexicon: &impl Words,
        touch: &TouchModel,
        taps: &[Tap],
        limit: f32,
    ) -> Option<(Candidate, u8)> {
        let best = self.run(lexicon, touch, taps, limit).pop()?;
        let freq = lexicon.frequency(&best.key);
        can_be_part(&best.word).then_some((best, freq))
    }

    fn prepare(&mut self, lexicon: &impl Words, touch: &TouchModel, taps: &[Tap]) {
        self.count = taps.len();
        self.max_cost = max_cost(taps.len());
        self.costs.clear();
        for (i, tap) in taps.iter().enumerate() {
            touch.costs(tap, self.weights.distance, &mut self.costs);
            self.typed[i + 1] = lexicon.symbol_id(tap.letter).unwrap_or(NO_SYMBOL);
            let is_doubled = i > 0 && taps[i - 1].letter == tap.letter;
            self.insert_costs[i + 1] = if is_doubled { self.weights.insert_double } else { self.weights.insert };
            if i == 0 {
                self.insert_costs[1] += self.weights.first;
            }
            self.rows[0][i + 1] = self.rows[0][i] + self.insert_costs[i + 1];
        }
    }

    fn visit_children(&mut self, lexicon: &impl Words, node: usize, depth: usize) {
        if depth >= self.count + BAND {
            return;
        }
        if self.wanted.strong_count() == 0 {
            return;
        }
        for child in lexicon.children(node) {
            let rarity = self.score(0.0, child.best);
            if child.best < self.least_freq || rarity >= self.worst_score {
                continue;
            }
            self.path[depth + 1] = child.symbol;
            let lowest = self.fill_row(depth + 1, child.symbol as usize);
            if lowest > self.max_cost || lowest + rarity >= self.worst_score {
                continue;
            }
            if child.freq >= self.least_freq {
                self.offer(lexicon, child.node, child.freq, depth + 1);
            }
            self.visit_children(lexicon, child.node, depth + 1);
        }
    }

    /// The price of a word letter that was not typed.
    #[inline]
    fn omission_cost(&self, rule: &SymbolRule, depth: usize, is_repeated: bool) -> f32 {
        match (rule.is_apostrophe, depth) {
            (true, _) => OMIT_APOSTROPHE,
            (false, 1) => self.weights.omit + self.weights.first,
            (false, _) if is_repeated => self.weights.omit_double,
            (false, _) => self.weights.omit,
        }
    }

    /// Computes the row for a trie path ending in symbol and returns the lowest cost any longer path can have.
    #[inline]
    fn fill_row(&mut self, depth: usize, symbol: usize) -> f32 {
        let rule = &self.rules[symbol];
        let code = symbol as u32;
        let previous = self.path[depth - 1];
        let omit = self.omission_cost(rule, depth, previous == code);
        let symbols = self.rules.len();
        let weights = self.weights;
        let (before, rest) = self.rows.split_at_mut(depth);
        let row = &mut rest[0];
        let above = &before[depth - 1];
        let from = depth.saturating_sub(BAND).max(1);
        let to = self.count.min(depth + BAND);
        let mut left = if from == 1 { above[0] + omit } else { f32::INFINITY };
        row[from - 1] = left;
        let mut lowest = left;
        for j in from..=to {
            let mut cost = (above[j - 1] + self.costs[(j - 1) * symbols + symbol]).min(left + self.insert_costs[j]);
            if j < depth + BAND {
                cost = cost.min(above[j] + omit);
            }
            if j > 1 {
                let pair = (self.typed[j - 1], self.typed[j]);
                let price = weights.transpose + if j == 2 { weights.first } else { 0.0 };
                if rule.digraph == Some(pair) {
                    cost = cost.min(above[j - 2] + DIGRAPH);
                } else if is_swapped(pair, code, previous) {
                    cost = cost.min(before[depth - 2][j - 2] + price);
                }
                lowest = lowest.min(open_swap(pair, code, above[j - 2] + price));
            }
            row[j] = cost;
            left = cost;
            lowest = lowest.min(cost);
        }
        lowest
    }

    fn offer(&mut self, lexicon: &impl Words, node: usize, freq: u8, depth: usize) {
        if depth + BAND < self.count {
            return;
        }
        let cost = self.rows[depth][self.count];
        if cost > self.max_cost {
            return;
        }
        let score = self.score(cost, freq);
        if score < self.worst_score {
            let symbols = self.path[1..=depth].iter();
            let key: String = symbols.map(|&symbol| lexicon.symbols()[symbol as usize]).collect();
            self.insert(lexicon.spell(node, &key), key, cost, freq);
        }
    }

    fn score(&self, cost: f32, freq: u8) -> f32 {
        cost + self.weights.rarity * (1.0 - f32::from(freq) / 255.0)
    }

    fn insert(&mut self, word: String, key: String, cost: f32, freq: u8) {
        let score = self.score(cost, freq);
        let at = self.found.partition_point(|other| other.score <= score);
        self.found.insert(at, Candidate { word, key, cost, score });
        self.found.truncate(self.keep);
        if self.found.len() == self.keep {
            self.worst_score = self.found[self.keep - 1].score.min(self.worst_score);
        }
    }
}
