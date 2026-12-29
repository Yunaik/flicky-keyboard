use crate::lexicon::Lexicon;
use crate::search::Candidate;
use crate::words::Words;

const MAGIC: u32 = 0x4b43_5250;
const HEADER_BYTES: usize = 12;
const SLOPE_UNIT: f64 = 1000.0;
/// How far the previous word is trusted against the general frequency, from 0 to 1.
const TRUST: f64 = 0.9;
const RARITY: f64 = 1.2;
const HIGHEST: f64 = 254.0;

/// A candidate with a score that also counts the word before it.
pub struct Ranked {
    pub word: String,
    pub cost: f64,
    pub score: f64,
}

/// Which words often follow which; only hashes and frequencies, no text.
pub struct WordPairs {
    hashes: Vec<u32>,
    freqs: Vec<u8>,
    /// How many frequency steps a doubling of use makes.
    slope: f64,
}

/// A 32-bit FNV-1a hash over UTF-16 units, as scripts/pairs.ts writes it. A rare mix-up only changes a word's rank.
fn hash_of(text: &str) -> u32 {
    text.chars().fold(0x811c_9dc5, hash_on)
}

/// The hash of a text that goes on with one more letter.
pub fn hash_on(hash: u32, letter: char) -> u32 {
    letter
        .encode_utf16(&mut <[u16; 2]>::default())
        .iter()
        .fold(hash, |hash, unit| (hash ^ u32::from(*unit)).wrapping_mul(0x0100_0193))
}

/// The hash of a pair before the letters of its second word.
pub fn start_of_pair(previous: &str) -> u32 {
    hash_on(hash_of(previous), ' ')
}

impl WordPairs {
    /// Reads a file of word pairs, or gives None for another file.
    pub fn open(bytes: &[u8]) -> Option<Self> {
        let numbers = |bytes: &[u8]| -> Vec<u32> {
            bytes.as_chunks::<4>().0.iter().map(|four| u32::from_le_bytes(*four)).collect()
        };
        let (header, rest) = bytes.split_at_checked(HEADER_BYTES)?;
        let [magic, count, slope] = numbers(header)[..] else { return None };
        let size = (count as usize).checked_mul(4)?;
        if magic != MAGIC || rest.len() != size.checked_add(count as usize)? {
            return None;
        }
        let (hashes, freqs) = rest.split_at(size);
        Some(Self { hashes: numbers(hashes), freqs: freqs.to_vec(), slope: f64::from(slope) / SLOPE_UNIT })
    }

    /// True when the table contains pairs that start with this word.
    pub fn knows(&self, previous: &str) -> bool {
        self.find(previous) > 0
    }

    /// The candidate judged by how well it fits after the previous word.
    pub fn in_context(&self, candidate: &Candidate, previous: &str, lexicon: &Lexicon) -> Ranked {
        let words: Vec<&str> = candidate.key.split(' ').collect();
        let general: Vec<u8> = words.iter().map(|word| lexicon.frequency(word)).collect();
        let (cost, score) = (f64::from(candidate.cost), f64::from(candidate.score));
        let lowest = general.iter().copied().fold(u8::MAX, u8::min);
        let score = if lowest == 0 {
            score
        } else {
            let before = std::iter::once(previous).chain(words.iter().copied());
            let fitting =
                before.zip(&words).zip(&general).map(|((before, word), &freq)| self.blend(before, word, freq));
            let step = (score - cost) / f64::from(255 - lowest).max(1.0);
            cost + RARITY * step * (255.0 - fitting.fold(f64::INFINITY, f64::min))
        };
        Ranked { word: candidate.word.clone(), cost, score }
    }

    /// The frequency of a word after another one, mixed with its general frequency.
    fn blend(&self, previous: &str, word: &str, general: u8) -> f64 {
        let usage = |freq: u8| (f64::from(freq) / self.slope).exp2();
        let follows = self.find(&format!("{previous} {word}"));
        let pair = if follows == 0 { 0.0 } else { TRUST * usage(follows) };
        HIGHEST.min(self.slope * (pair + (1.0 - TRUST) * usage(general)).log2())
    }

    fn find(&self, key: &str) -> u8 {
        self.frequency(hash_of(key))
    }

    /// How common the pair with this hash is, or 0.
    pub fn frequency(&self, hash: u32) -> u8 {
        self.hashes.binary_search(&hash).map_or(0, |at| self.freqs[at])
    }
}
