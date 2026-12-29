use flicky_core::lexicon::{Lexicon, LoadError};
use flicky_core::search::{PRICES, Searcher};
use flicky_core::touch::{KeyCenter, Tap, TouchModel};
use flicky_core::words::Words;
use std::sync::{Arc, Weak};

const GERMAN: &[u8] = include_bytes!("german.dict");
const ROWS: [(&str, f32); 3] = [("qwertzuiopü", 0.5), ("asdfghjklöä", 0.5), ("yxcvbnm", 2.5)];

fn keys() -> Vec<KeyCenter> {
    let row = |(y, (letters, x)): (usize, &(&'static str, f32))| {
        let (x, y) = (*x, y as f32 + 0.5);
        letters.chars().enumerate().map(move |(i, letter)| KeyCenter { letter, x: x + i as f32, y }).collect::<Vec<_>>()
    };
    ROWS.iter().enumerate().flat_map(row).collect()
}

fn suggest(lexicon: &Lexicon, text: &str) -> Vec<String> {
    let keys = keys();
    let taps: Vec<Tap> = text
        .chars()
        .map(|letter| {
            let key = keys.iter().find(|key| key.letter == letter);
            Tap { letter, x: key.map_or(-9.0, |k| k.x), y: key.map_or(-9.0, |k| k.y) }
        })
        .collect();
    let touch = TouchModel::new(keys, lexicon);
    let wanted = Arc::new(());
    Searcher::new(lexicon, PRICES, Arc::downgrade(&wanted))
        .search(lexicon, &touch, &taps)
        .into_iter()
        .map(|found| found.word)
        .collect()
}

#[test]
fn german_typing_errors_find_the_intended_word() {
    let lexicon = Lexicon::open(GERMAN).unwrap();
    for (typed, wanted) in [
        ("fur", "für"),
        ("fuer", "für"),
        ("strasse", "Straße"),
        ("nihct", "nicht"),
        ("haus", "Haus"),
        ("iphone", "iPhone"),
        ("groesser", "größer"),
        ("zwischwn", "zwischen"),
    ] {
        assert_eq!(suggest(&lexicon, typed).first().map(String::as_str), Some(wanted), "{typed}");
    }
    assert!(suggest(&lexicon, "qqqqqq").is_empty());
    assert!(suggest(&lexicon, "").is_empty());
    assert!(suggest(&lexicon, &"a".repeat(33)).is_empty());
}

#[test]
fn lookup_knows_whole_words_only() {
    let lexicon = Lexicon::open(GERMAN).unwrap();
    assert_eq!(lexicon.lookup("STRASSE").as_deref(), Some("Strasse"));
    assert_eq!(lexicon.lookup("straße").as_deref(), Some("Straße"));
    assert_eq!(lexicon.lookup("IPHONE").as_deref(), Some("iPhone"));
    assert_eq!(lexicon.lookup("stra"), None);
    assert!(lexicon.next_symbols("str").len() == 1 && lexicon.next_symbols("xx").is_empty());
}

#[test]
fn wrong_files_are_refused() {
    assert_eq!(Lexicon::open(b"").err(), Some(LoadError::NotADictionary));
    assert_eq!(Lexicon::open(&[0; 64]).err(), Some(LoadError::NotADictionary));
    for length in 4..GERMAN.len() {
        assert!(Lexicon::open(&GERMAN[..length]).is_err(), "{length} bytes");
    }
}

#[test]
fn a_damaged_byte_never_crashes_the_keyboard() {
    for at in 0..GERMAN.len() {
        for change in [0x01, 0x80, 0xff] {
            let mut bytes = GERMAN.to_vec();
            bytes[at] ^= change;
            if let Ok(lexicon) = Lexicon::open(&bytes) {
                suggest(&lexicon, "strasse");
                lexicon.lookup("iphone");
            }
        }
    }
}

#[test]
fn an_accent_costs_something_only_when_it_has_a_key() {
    let lexicon = Lexicon::open(GERMAN).unwrap();
    let cost = |keys: Vec<KeyCenter>, letter: char| {
        let touch = TouchModel::new(keys, &lexicon);
        let mut costs = Vec::new();
        touch.costs(&touch.centered(letter), 1.0, &mut costs);
        costs[lexicon.symbol_id('ü').unwrap() as usize]
    };
    let without: Vec<KeyCenter> = keys().into_iter().filter(|key| key.letter != 'ü').collect();
    assert!(cost(keys(), 'u') > 0.05);
    assert_eq!(cost(without.clone(), 'u'), 0.0);
    assert!(cost(without, 'q') > 0.5);
}

#[test]
fn a_search_that_nobody_waits_for_ends_without_words() {
    let lexicon = Lexicon::open(GERMAN).unwrap();
    let touch = TouchModel::new(keys(), &lexicon);
    let taps: Vec<Tap> = "strasse".chars().map(|letter| touch.centered(letter)).collect();
    assert!(Searcher::new(&lexicon, PRICES, Weak::new()).search(&lexicon, &touch, &taps).is_empty());
}
