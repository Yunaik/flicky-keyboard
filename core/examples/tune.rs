//! Searches for the weights that correct the most of tests/typos.txt and of simulated sloppy typing: chosen on even
//! cases, checked on odd ones.
use flicky_core::lexicon::Lexicon;
use flicky_core::search::{PRICES, Prices, Searcher, Weights};
use flicky_core::touch::{KeyCenter, Tap, TouchModel};
use flicky_core::words::Words;
use std::error::Error;
use std::sync::Arc;
use std::thread;

const COMMON: u8 = 110;
const TYPOS: &str = include_str!("../tests/typos.txt");
const EN: [&str; 3] = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];
const DE: [&str; 3] = ["qwertzuiopü", "asdfghjklöä", "yxcvbnm"];

struct Language {
    lexicon: Lexicon,
    keys: Vec<KeyCenter>,
    cases: Vec<(&'static str, &'static str)>,
}

fn open(code: &str, folder: &str, rows: [&str; 3]) -> Result<Language, Box<dyn Error>> {
    let path = format!("{}/../{folder}/{code}.dict", env!("CARGO_MANIFEST_DIR"));
    let widest = rows.iter().map(|row| row.chars().count()).max().unwrap_or(0) as f32;
    let row = |(y, row): (usize, &&str)| {
        let margin = (widest - row.chars().count() as f32) / 2.0;
        let place = move |(i, letter)| KeyCenter { letter, x: margin + i as f32 + 0.5, y: y as f32 + 0.5 };
        row.chars().enumerate().map(place).collect::<Vec<_>>()
    };
    let split = |line: &'static str| line.strip_prefix(code)?.trim().split_once(' ');
    Ok(Language {
        lexicon: Lexicon::open(&std::fs::read(path)?)?,
        keys: rows.iter().enumerate().flat_map(row).collect(),
        cases: TYPOS.lines().filter_map(split).filter(|(typed, wanted)| typed != wanted).collect(),
    })
}

type Case = (Vec<Tap>, String);

/// Repeatable random numbers from 0 to 1.
struct Dice(u64);

impl Dice {
    fn next(&mut self) -> f32 {
        self.0 = self.0 * 48271 % 2_147_483_647;
        self.0 as f32 / 2_147_483_647.0
    }

    fn normal(&mut self) -> f32 {
        (-2.0 * self.next().ln()).sqrt() * (std::f32::consts::TAU * self.next()).cos()
    }
}

fn common_words(lexicon: &Lexicon, node: usize, prefix: &mut String, words: &mut Vec<String>) {
    for child in lexicon.children(node) {
        if child.best < COMMON {
            continue;
        }
        prefix.push(lexicon.symbols()[child.symbol as usize]);
        if child.freq >= COMMON && prefix.chars().count() > 2 {
            words.push(prefix.clone());
        }
        common_words(lexicon, child.node, prefix, words);
        prefix.pop();
    }
}

/// Taps that scatter around the keys of a text; each tap counts as the letter of the nearest key.
fn scattered(language: &Language, text: &str, scatter: f32, dice: &mut Dice) -> Option<Vec<Tap>> {
    let key_of = |c: char| language.keys.iter().find(|key| key.letter == c);
    let mut tap = |key: &KeyCenter| {
        let (x, y) = (key.x + scatter * dice.normal(), key.y + scatter * dice.normal());
        let gap = |k: &&KeyCenter| (k.x - x).powi(2) + (k.y - y).powi(2);
        let nearest = language.keys.iter().min_by(|a, b| gap(a).total_cmp(&gap(b))).unwrap_or(key);
        Tap { letter: nearest.letter, x, y }
    };
    text.chars().map(|c| key_of(c).map(&mut tap)).collect()
}

/// Common words typed loosely; with pairs, two of them without the space.
fn sloppy(language: &Language, scatter: f32, pairs: bool, count: usize) -> Vec<Case> {
    let (mut words, mut dice) = (Vec::new(), Dice(17));
    common_words(&language.lexicon, 0, &mut String::new(), &mut words);
    let frequent: Vec<&String> = words.iter().filter(|word| language.lexicon.frequency(word) >= 150).collect();
    let mut cases = Vec::new();
    while cases.len() < count {
        let mut pick = |from: usize| (dice.next() * from as f32) as usize % from;
        let wanted = match pairs {
            true => format!("{} {}", frequent[pick(frequent.len())], frequent[pick(frequent.len())]),
            false => words[pick(words.len())].clone(),
        };
        if let Some(taps) = scattered(language, &wanted.replace(' ', ""), scatter, &mut dice) {
            cases.push((taps, wanted));
        }
    }
    cases
}

/// How many of the even and odd cases have the wanted word first; exact words count as they are.
fn count(language: &Language, cases: &[Case], prices: Prices, misses: &mut Vec<String>) -> [usize; 2] {
    let touch = TouchModel::new(language.keys.clone(), &language.lexicon);
    let wanted = Arc::new(());
    let mut searcher = Searcher::new(&language.lexicon, prices, Arc::downgrade(&wanted));
    let mut right = [0, 0];
    for (i, (taps, wanted)) in cases.iter().enumerate() {
        let typed: String = taps.iter().map(|tap| tap.letter).collect();
        let found = searcher.search(&language.lexicon, &touch, taps);
        let is_right = typed == *wanted
            || found.iter().map(|c| c.word.to_lowercase()).find(|word| *word != typed) == Some(wanted.to_lowercase());
        right[i % 2] += usize::from(is_right);
        if !is_right {
            misses.push(format!("{typed} (wanted {wanted})"));
        }
    }
    right
}

fn grid() -> Vec<Prices> {
    let mut all = Vec::new();
    for distance in [0.15, 0.2, 0.25, 0.3] {
        for rarity in [0.8, 1.1, 1.5] {
            for omit in [0.5, 0.7] {
                for missing_space in [0.4, 0.6, 0.8] {
                    all.push(Prices {
                        loose: Weights { distance, rarity, omit, missing_space, ..PRICES.loose },
                        ..PRICES
                    });
                }
            }
        }
    }
    all
}

/// The groups of cases with their share in the score.
fn groups(languages: &[Language]) -> Vec<(&'static str, usize, Vec<Case>)> {
    let mut groups = Vec::new();
    for (i, language) in languages.iter().enumerate() {
        let touch = TouchModel::new(language.keys.clone(), &language.lexicon);
        let typo =
            |(typed, wanted): &(&str, &str)| (typed.chars().map(|c| touch.centered(c)).collect(), (*wanted).to_owned());
        groups.push(("typos", i, language.cases.iter().map(typo).collect()));
        let mut dice = Dice(5);
        let real =
            |(typed, wanted): &(&str, &str)| Some((scattered(language, typed, 0.18, &mut dice)?, (*wanted).to_owned()));
        groups.push(("typos with real aim", i, language.cases.iter().filter_map(real).collect()));
        for (name, scatter) in [("scatter 0.3", 0.3), ("scatter 0.4", 0.4), ("scatter 0.5", 0.5), ("scatter 0.6", 0.6)]
        {
            groups.push((name, i, sloppy(language, scatter, false, 240)));
        }
        groups.push(("two words", i, sloppy(language, 0.35, true, 240)));
    }
    groups
}

fn main() -> Result<(), Box<dyn Error>> {
    let languages = [open("en", "entry/src/main/resources/rawfile", EN)?, open("de", "downloads", DE)?];
    let groups = groups(&languages);
    let rates = |prices: Prices, half: usize| -> Vec<f32> {
        let rate = |(_, i, cases): &(&str, usize, Vec<Case>)| {
            200.0 * count(&languages[*i], cases, prices, &mut Vec::new())[half] as f32 / cases.len() as f32
        };
        groups.iter().map(rate).collect()
    };
    let show = |name: &str, w: Prices| {
        let l = w.loose;
        println!("{name}: distance {} rarity {} omit {} space {}", l.distance, l.rarity, l.omit, l.missing_space);
        let unseen = rates(w, 1);
        let parts =
            groups.iter().zip(&unseen).map(|((group, i, _), rate)| format!("{} {group} {rate:.0}%", ["en", "de"][*i]));
        println!("  unseen half: {}", parts.collect::<Vec<_>>().join(", "));
    };
    show("current", PRICES);
    if std::env::args().nth(1).as_deref() != Some("search") {
        return Ok(());
    }
    // Misspellings count as much as all loose typing together.
    let score = |w: Prices| -> f32 {
        rates(w, 0)
            .iter()
            .zip(&groups)
            .map(|(rate, (name, ..))| if name.starts_with("typos") { rate * 2.5 } else { *rate })
            .sum()
    };
    let all = grid();
    let part = all.len().div_ceil(thread::available_parallelism()?.get());
    let mut results: Vec<(f32, Prices)> = thread::scope(|scope| {
        let work =
            all.chunks(part).map(|chunk| scope.spawn(|| chunk.iter().map(|w| (score(*w), *w)).collect::<Vec<_>>()));
        work.collect::<Vec<_>>().into_iter().flat_map(|thread| thread.join().unwrap_or_default()).collect()
    });
    results.sort_by(|a, b| b.0.total_cmp(&a.0));
    for (_, w) in results.iter().take(4) {
        show("best", *w);
    }
    Ok(())
}
