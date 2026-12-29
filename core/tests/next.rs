use flicky_core::engine::{Engine, Question, Table};

const GERMAN: &[u8] = include_bytes!("german.dict");
const NEXT_WORDS: u32 = 13;
const LEARN_PAIRS: u32 = 14;

fn hash_of(text: &str) -> u32 {
    text.encode_utf16().fold(0x811c_9dc5, |hash, unit| (hash ^ u32::from(unit)).wrapping_mul(0x0100_0193))
}

/// A file as scripts/pairs.ts writes it.
fn pairs(pairs: &[(&str, u8)]) -> Vec<u8> {
    let mut sorted: Vec<(u32, u8)> = pairs.iter().map(|(pair, freq)| (hash_of(pair), *freq)).collect();
    sorted.sort_unstable();
    let numbers = [0x4b43_5250, sorted.len() as u32, 10_000].into_iter().chain(sorted.iter().map(|(hash, _)| *hash));
    numbers.flat_map(u32::to_le_bytes).chain(sorted.iter().map(|(_, freq)| *freq)).collect()
}

fn engine(table: &[(&str, u8)]) -> Engine {
    let mut engine = Engine::open(GERMAN, "a,0.5,0.5").unwrap();
    engine.attach(Table::Pairs, &pairs(table)).unwrap();
    engine
}

fn ask(engine: &mut Engine, question: u32, text: &str) -> Option<String> {
    engine.answer(Question::try_from(question).ok()?, text)
}

fn after(engine: &mut Engine, previous: &str) -> Vec<String> {
    ask(engine, NEXT_WORDS, previous).unwrap().lines().map(str::to_owned).collect()
}

#[test]
fn the_words_that_follow_come_best_first_in_their_own_spelling() {
    let mut engine =
        engine(&[("das haus", 180), ("das nicht", 200), ("das für", 190), ("das straße", 170), ("die haus", 210)]);
    assert_eq!(after(&mut engine, "das"), ["nicht", "für", "Haus"]);
    assert_eq!(after(&mut engine, "die"), ["Haus"]);
    assert!(after(&mut engine, "xyz").is_empty());
}

#[test]
fn a_pair_that_the_user_wrote_twice_comes_first() {
    let mut engine = engine(&[("das nicht", 250)]);
    let haus = hash_of("das haus");
    ask(&mut engine, LEARN_PAIRS, &format!("{haus} 1")).unwrap();
    assert_eq!(after(&mut engine, "das"), ["nicht"]);
    ask(&mut engine, LEARN_PAIRS, &format!("{haus} 2\n{} 3", hash_of("das für"))).unwrap();
    assert_eq!(after(&mut engine, "das"), ["für", "Haus", "nicht"]);
    ask(&mut engine, LEARN_PAIRS, &format!("{haus} 0")).unwrap();
    assert_eq!(after(&mut engine, "das"), ["für", "nicht"]);
}

#[test]
fn the_users_own_words_can_follow_and_no_word_comes_twice() {
    let mut engine = engine(&[("das zorgblat", 200), ("das haus", 190)]);
    ask(&mut engine, 8, "zorgblat\tZorgblat\nhaus\tHAUS").unwrap();
    assert_eq!(after(&mut engine, "das"), ["Zorgblat", "HAUS"]);
}

#[test]
fn a_rare_word_is_not_offered() {
    let mut engine = engine(&[("das iphone", 240), ("das haus", 150), ("das fahren", 1)]);
    let rare = ask(&mut engine, 4, "iphone").unwrap().parse::<u8>().unwrap();
    assert!((1..130).contains(&rare), "{rare}");
    assert_eq!(ask(&mut engine, 4, "fahren").as_deref(), Some("130"));
    assert_eq!(after(&mut engine, "das"), ["Haus", "fahren"]);
}

#[test]
fn learned_pairs_work_without_a_table_and_wrong_lines_are_refused() {
    let mut engine = Engine::open(GERMAN, "a,0.5,0.5").unwrap();
    assert!(after(&mut engine, "das").is_empty());
    ask(&mut engine, LEARN_PAIRS, &format!("{} 2", hash_of("das haus"))).unwrap();
    assert_eq!(after(&mut engine, "das"), ["Haus"]);
    assert_eq!(ask(&mut engine, LEARN_PAIRS, "das haus"), None);
}
