//! Turns typed letters into characters: pinyin, Zhuyin, Cangjie or kana.
use std::collections::HashSet;

const INITIALS: char = '*';
const TONES: [char; 4] = ['ˊ', 'ˇ', 'ˋ', '˙'];
const LONGEST_SPELLING: usize = 32;
const MOST_CONVERSIONS: usize = 40;
const MOST_COMPLETIONS: usize = 8;
/// Four bits, so that a finished word wins over a guess of the same frequency.
const COMPLETION_COST: u32 = 32;
/// Eight bits: how much likelier other letters must be before they replace the typed ones.
const REPAIR_COST: u32 = 64;
const LINE_END: u16 = b'\n' as u16;
const TAB: u16 = b'\t' as u16;

/// Characters for the first `used` typed letters.
#[derive(Debug, PartialEq, Eq)]
pub struct Conversion {
    pub text: String,
    pub used: usize,
    /// The typed letters stood for nothing and other ones were read.
    pub is_repaired: bool,
}

/// A word in characters; cost is eighths of a bit, lower for common words.
struct Word {
    text: String,
    /// Its syllables with an apostrophe between them.
    spelling: String,
    cost: u32,
}

#[derive(Clone, Default)]
struct Reading {
    text: String,
    cost: u32,
}

/// Lines sorted by their letters; each has a key and its words, common ones first.
pub struct CharacterBook {
    units: Vec<u16>,
    /// Where each line starts and ends.
    lines: Vec<(u32, u32)>,
}

/// An apostrophe or a tone of Zhuyin ends a syllable; the table has no tones.
fn is_separator(char: char) -> bool {
    char == '\'' || TONES.contains(&char)
}

fn letters_of(typed: &str) -> Vec<char> {
    typed.chars().filter(|char| !is_separator(*char)).collect()
}

/// The ends of the syllables that are marked, counted in letters.
fn cuts_of(spelling: &str) -> Vec<usize> {
    let mut letters = 0;
    let mut cuts = Vec::new();
    for char in spelling.chars() {
        if is_separator(char) {
            cuts.push(letters);
        } else {
            letters += 1;
        }
    }
    cuts
}

/// True for a word that has the end of a syllable at every cut inside these letters; start is their place in the text.
fn fits(word: &Word, length: usize, cuts: &[usize], start: usize) -> bool {
    let mut inside = cuts.iter().filter(|&&cut| cut > start && cut < start + length);
    inside.all(|cut| cuts_of(&word.spelling).contains(&(cut - start)))
}

fn read_word(entry: &[u16]) -> Option<Word> {
    let entry = String::from_utf16(entry).ok()?;
    let mut parts = entry.split(' ');
    let (spelling, text, cost) = (parts.next()?, parts.next()?, parts.next()?.parse().ok()?);
    Some(Word { text: text.to_owned(), spelling: spelling.to_owned(), cost })
}

/// The cheaper of two readings; the first one wins a tie.
fn cheaper(best: Option<Reading>, other: Reading) -> Option<Reading> {
    best.filter(|best| best.cost <= other.cost).or(Some(other))
}

/// Typed letters with the syllable ends that the user marked.
struct Typed {
    letters: Vec<char>,
    cuts: Vec<usize>,
}

impl Typed {
    fn new(typed: &str) -> Self {
        Self { letters: letters_of(typed), cuts: cuts_of(typed) }
    }
}

impl CharacterBook {
    /// Reads a table, or gives None for a file that is no text.
    pub fn open(bytes: &[u8]) -> Option<Self> {
        let (pairs, rest) = bytes.as_chunks::<2>();
        let units: Vec<u16> = pairs.iter().map(|pair| u16::from_le_bytes(*pair)).collect();
        if units.is_empty() || !rest.is_empty() {
            return None;
        }
        let mut lines = Vec::new();
        let mut start = 0;
        for line in units.split(|unit| *unit == LINE_END) {
            let end = start + u32::try_from(line.len()).ok()?;
            lines.push((start, end));
            start = end + 1;
        }
        Some(Self { units, lines })
    }

    /// What the letters can mean, best first: all of them, then only the first ones. `repairs` gives other spellings
    /// that fit the touches; it runs only for letters that stand for nothing.
    pub fn convert(&self, typed: &str, repairs: impl FnOnce() -> Vec<String>) -> Vec<Conversion> {
        let read = Typed::new(typed);
        let length = typed.chars().count();
        let sentence = self.sentence(&read);
        let mut whole = self.words(&read, 0, read.letters.len());
        whole.extend(self.completions(&read, 0));
        // Letters that are a word, or the start of one, are meant as they are.
        let repaired = if whole.is_empty() {
            self.repaired(&repairs(), read.letters.len(), sentence.as_ref())
        } else {
            Vec::new()
        };
        let full = |text: String, is_repaired| Conversion { text, used: length, is_repaired };
        let found = repaired.into_iter().map(|text| full(text, true));
        let found = found.chain(sentence.map(|sentence| full(sentence.text, false)));
        let found = found.chain(whole.into_iter().map(|word| full(word.text, false)));
        let mut seen = HashSet::new();
        let new = |conversion: &Conversion| seen.insert(conversion.text.clone());
        found.chain(self.beginnings(typed, &read)).filter(new).take(MOST_CONVERSIONS).collect()
    }

    /// Words for only the first letters, the longest first.
    fn beginnings<'a>(&'a self, typed: &'a str, read: &'a Typed) -> impl Iterator<Item = Conversion> + 'a {
        (1..read.letters.len()).rev().flat_map(move |length| {
            // The marks right after these letters belong to them.
            let used = typed.chars().scan(0, |letters, char| {
                *letters += usize::from(!is_separator(char));
                (*letters <= length).then_some(())
            });
            let used = used.count();
            let words = self.words(read, 0, length).into_iter();
            words.map(move |word| Conversion { text: word.text, used, is_repaired: false })
        })
    }

    /// What other spellings mean; beside a sentence only those with as many letters that are clearly likelier.
    fn repaired(&self, repairs: &[String], length: usize, typed: Option<&Reading>) -> Vec<String> {
        let mut found = Vec::new();
        for repair in repairs {
            let read = Typed { letters: repair.chars().collect(), cuts: Vec::new() };
            let Some(sentence) = self.sentence(&read) else { continue };
            let is_likelier =
                typed.is_none_or(|typed| read.letters.len() == length && sentence.cost + REPAIR_COST < typed.cost);
            if is_likelier {
                found.push(sentence.text);
                found.extend(self.words(&read, 0, read.letters.len()).into_iter().map(|word| word.text));
            }
        }
        found
    }

    /// The likeliest words for all letters; the last word may be unfinished.
    fn sentence(&self, typed: &Typed) -> Option<Reading> {
        let length = typed.letters.len();
        let mut best = vec![Some(Reading::default())];
        for end in 1..=length {
            let from = end.saturating_sub(LONGEST_SPELLING);
            best.push(Self::likeliest(&best, from..end, 0, |start| self.words(typed, start, end)));
        }
        let whole = best[length].take();
        whole.or_else(|| Self::likeliest(&best, 0..length, COMPLETION_COST, |start| self.completions(typed, start)))
    }

    /// The cheapest way to go on from one of the starts with the first word that fits there.
    fn likeliest(
        best: &[Option<Reading>],
        starts: std::ops::Range<usize>,
        extra: u32,
        words_from: impl Fn(usize) -> Vec<Word>,
    ) -> Option<Reading> {
        starts.fold(None, |winner, start| {
            let Some(before) = &best[start] else { return winner };
            let Some(word) = words_from(start).into_iter().next() else { return winner };
            let cost = before.cost + word.cost + extra;
            cheaper(winner, Reading { text: format!("{}{}", before.text, word.text), cost })
        })
    }

    /// The words with exactly the letters from start to end.
    fn words(&self, typed: &Typed, start: usize, end: usize) -> Vec<Word> {
        let mut words = self.row(typed.letters[start..end].iter().copied());
        words.retain(|word| fits(word, end - start, &typed.cuts, start));
        words
    }

    /// Common words that begin with the letters from start on, or whose syllables do.
    fn completions(&self, typed: &Typed, start: usize) -> Vec<Word> {
        let letters = &typed.letters[start..];
        let mut words = self.row(std::iter::once(INITIALS).chain(letters.iter().copied()));
        // One letter begins thousands of words; the row of first letters has the common ones.
        if letters.len() > 1 {
            let key: Vec<u16> = letters.iter().collect::<String>().encode_utf16().collect();
            let lines = self.lines[self.place(&key)..].iter().map(|line| self.text(*line));
            let longer = lines.take_while(|line| line.starts_with(&key)).filter_map(Self::commonest);
            words.extend(longer.filter(|word| fits(word, letters.len(), &typed.cuts, start)));
        }
        // A mark after a first letter can also mean that letter alone, so those words only come later.
        words.sort_by_cached_key(|word| (!fits(word, letters.len(), &typed.cuts, start), word.cost));
        words.truncate(MOST_COMPLETIONS);
        words
    }

    fn row(&self, letters: impl Iterator<Item = char>) -> Vec<Word> {
        let mut key: Vec<u16> = letters.collect::<String>().encode_utf16().collect();
        key.push(TAB);
        let line = self.lines.get(self.place(&key)).map(|line| self.text(*line));
        let entries = line.and_then(|line| line.strip_prefix(key.as_slice()));
        entries.map_or(Vec::new(), |entries| entries.split(|unit| *unit == TAB).filter_map(read_word).collect())
    }

    /// Reads only the first word of a line, because a prefix can have thousands of lines.
    fn commonest(line: &[u16]) -> Option<Word> {
        line.split(|unit| *unit == TAB).nth(1).and_then(read_word)
    }

    fn text(&self, (start, end): (u32, u32)) -> &[u16] {
        &self.units[start as usize..end as usize]
    }

    /// The number of the first line that is not before this text.
    fn place(&self, text: &[u16]) -> usize {
        self.lines.binary_search_by(|line| self.text(*line).cmp(text)).unwrap_or_else(|at| at)
    }
}
