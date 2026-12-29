use crate::pairs::{WordPairs, hash_on, start_of_pair};
use crate::words::Words;
use std::collections::{HashMap, HashSet};

const MOST_WORDS: usize = 3;
/// Rarer words are left out: with them, chance matches of the hashes and the time of a walk grow, and hits do not.
const COMMON: u8 = 130;
/// How often the user writes a pair before it is offered.
const USES_BEFORE_OFFERING: u8 = 2;
const OWN_FIRST: u16 = 256;

/// How often the user wrote pairs of words, by the hashes of the pairs.
#[derive(Default)]
pub struct OwnPairs(HashMap<u32, u8>);

impl OwnPairs {
    /// Reads "hash times" lines; 0 times are as good as none. None when a line is something else.
    pub fn learn(&mut self, lines: &str) -> Option<()> {
        lines.lines().try_for_each(|line| {
            let (hash, times) = line.split_once(' ')?;
            self.0.insert(hash.parse().ok()?, times.parse().ok()?);
            Some(())
        })
    }
}

struct Found {
    score: u16,
    key: String,
    word: String,
}

/// What is known about the words that follow one word.
pub struct Following<'a> {
    pub pairs: Option<&'a WordPairs>,
    pub own: &'a OwnPairs,
}

impl Following<'_> {
    /// The common words that often follow a word, best first; those of the user win over the same ones in the dictionary.
    pub fn next_words(&self, previous: &str, personal: &impl Words, lexicon: &impl Words) -> Vec<String> {
        let (start, mut found) = (start_of_pair(previous), Vec::new());
        self.walk(personal, 0, &mut String::new(), start, &mut found);
        self.walk(lexicon, 0, &mut String::new(), start, &mut found);
        found.sort_by_key(|one| std::cmp::Reverse(one.score));
        let mut keys = HashSet::new();
        found.into_iter().filter(|one| keys.insert(one.key.clone())).take(MOST_WORDS).map(|one| one.word).collect()
    }

    /// Collects the words below a node that follow; the hash of a pair grows letter by letter along the trie.
    fn walk(&self, words: &impl Words, node: usize, key: &mut String, hash: u32, found: &mut Vec<Found>) {
        for child in words.children(node).filter(|child| child.best >= COMMON) {
            let letter = words.symbols()[child.symbol as usize];
            let hash = hash_on(hash, letter);
            key.push(letter);
            let score = if child.freq >= COMMON { self.score(hash) } else { 0 };
            if score > 0 {
                found.push(Found { score, key: key.clone(), word: words.spell(child.node, key) });
            }
            self.walk(words, child.node, key, hash, found);
            key.pop();
        }
    }

    fn score(&self, hash: u32) -> u16 {
        match self.own.0.get(&hash) {
            Some(&times) if times >= USES_BEFORE_OFFERING => OWN_FIRST + u16::from(times),
            _ => self.pairs.map_or(0, |pairs| u16::from(pairs.frequency(hash))),
        }
    }
}
