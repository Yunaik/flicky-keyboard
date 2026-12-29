use flicky_core::engine::{Engine, Question, Table};
use flicky_core::lexicon::{Lexicon, LoadError};
use flicky_core::pairs::WordPairs;
use flicky_core::search::Candidate;

const GERMAN: &[u8] = include_bytes!("german.dict");
const KEYS: &str =
    "h,5.5,1.5 a,0.5,1.5 u,6.5,0.5 s,1.5,1.5 z,5.5,0.5 o,8.5,0.5 r,3.5,0.5 g,4.5,1.5 b,4.5,2.5 l,8.5,1.5 t,4.5,0.5";

fn german() -> Engine {
    Engine::open(GERMAN, KEYS).unwrap()
}

fn ask(engine: &mut Engine, question: Question, text: &str) -> String {
    engine.answer(question, text).expect("an answer")
}

/// The words of an answer to Rank.
fn ranked(engine: &mut Engine, text: &str) -> Vec<String> {
    let answer = ask(engine, Question::Rank, text);
    answer.lines().skip(1).filter_map(|line| line.split('\t').next()).map(str::to_owned).collect()
}

fn numbers(numbers: &[u32]) -> Vec<u8> {
    numbers.iter().flat_map(|number| number.to_le_bytes()).collect()
}

fn pairs(entries: &[(&str, u8)]) -> Vec<u8> {
    pairs_with(entries, 6)
}

fn pairs_with(entries: &[(&str, u8)], slope: u32) -> Vec<u8> {
    let hash = |text: &str| {
        text.encode_utf16().fold(0x811c_9dc5_u32, |hash, unit| (hash ^ u32::from(unit)).wrapping_mul(0x0100_0193))
    };
    let mut sorted: Vec<(u32, u8)> = entries.iter().map(|(text, freq)| (hash(text), *freq)).collect();
    sorted.sort_unstable();
    let mut file = numbers(&[0x4b43_5250, sorted.len() as u32, slope * 1000]);
    file.extend(numbers(&sorted.iter().map(|one| one.0).collect::<Vec<_>>()));
    file.extend(sorted.iter().map(|one| one.1));
    file
}

fn table(lines: &str) -> Vec<u8> {
    lines.encode_utf16().flat_map(u16::to_le_bytes).collect()
}

#[test]
fn an_own_word_is_spelled_suggested_and_continued_until_it_is_forgotten() {
    let mut engine = german();
    assert_eq!(ask(&mut engine, Question::SpellOwn, "zorgblat"), "");
    ask(&mut engine, Question::Learn, "zorgblat\tZorgBlat\nhaus\tHAUS");
    assert_eq!(ask(&mut engine, Question::SpellOwn, "zorgblat"), "ZorgBlat");
    assert_eq!(ranked(&mut engine, "\tz o r g b l s t")[0], "ZorgBlat");
    assert_eq!(ask(&mut engine, Question::NextLetters, "zorg"), "b 170\n");
    ask(&mut engine, Question::Forget, "zorgblat\tZorgBlat");
    assert_eq!(ask(&mut engine, Question::SpellOwn, "zorgblat"), "");
    assert_eq!(ask(&mut engine, Question::NextLetters, "zorg"), "");
    assert!(!ranked(&mut engine, "\tz o r g b l s t").contains(&"ZorgBlat".to_owned()));
    assert_eq!(ask(&mut engine, Question::SpellOwn, "haus"), "HAUS");
}

#[test]
fn a_word_with_two_spellings_keeps_the_other_one_when_the_first_is_forgotten() {
    let mut engine = german();
    ask(&mut engine, Question::Learn, "tor\tTOR\ntor\tTor\ntor\tTor\ntorg\ttorg");
    assert_eq!(ask(&mut engine, Question::SpellOwn, "tor"), "TOR");
    ask(&mut engine, Question::Forget, "tor\tTOR\nunbekannt\tUnbekannt\ntorgau\tTorgau");
    assert_eq!(ask(&mut engine, Question::SpellOwn, "tor"), "Tor");
    ask(&mut engine, Question::Forget, "tor\tTor");
    assert_eq!(ask(&mut engine, Question::SpellOwn, "tor"), "");
    assert_eq!(ask(&mut engine, Question::SpellOwn, "torg"), "torg");
}

#[test]
fn own_words_can_have_every_hangul_syllable() {
    let mut engine = german();
    let line = |code: u32| format!("{0}하{0}\t{0}하{0}\n", char::from_u32(code).unwrap());
    let words: String = (0xac00..0xd7a4).map(line).collect();
    assert!(engine.answer(Question::Learn, &words).is_some());
    // Numbers of one byte would mix up the first two.
    for word in ["가하가", "각하각", "까하까", "힣하힣"] {
        assert_eq!(ask(&mut engine, Question::SpellOwn, word), word);
        let taps = word.chars().map(String::from).collect::<Vec<_>>().join(" ");
        assert_eq!(ranked(&mut engine, &format!("\t{taps}"))[0], word);
    }
    assert_eq!(ask(&mut engine, Question::NextLetters, "힣하"), "힣 170\n");
}

#[test]
fn a_line_without_a_word_is_refused_and_the_words_before_it_stay() {
    let mut engine = german();
    assert_eq!(engine.answer(Question::Learn, "zorg\tzorg\nno word"), None);
    assert_eq!(ask(&mut engine, Question::SpellOwn, "zorg"), "zorg");
    assert_eq!(ranked(&mut engine, "\tz o r g")[0], "zorg");
}

#[test]
fn moved_keys_change_which_word_the_same_touches_mean() {
    let mut engine = german();
    ask(&mut engine, Question::Learn, "za\tza\nba\tba");
    let touches = "\tz,1,0.5 a,0.5,1.5";
    ask(&mut engine, Question::MoveKeys, "z,1,0.5 a,0.5,1.5 b,9,2.5");
    assert_eq!(ranked(&mut engine, touches)[0], "za");
    ask(&mut engine, Question::MoveKeys, "z,9,2.5 a,0.5,1.5 b,1,0.5");
    assert_eq!(ranked(&mut engine, &touches.replace('z', "b"))[0], "ba");
}

#[test]
fn a_word_that_often_follows_the_previous_one_moves_up() {
    let mut engine = german();
    ask(&mut engine, Question::Learn, "kaiju\tKaiju");
    let alone = ask(&mut engine, Question::Rank, "das\th a u s");
    assert!(alone.starts_with("0\nHaus\t"), "{alone}");
    engine.attach(Table::Pairs, &pairs(&[("das", 1), ("das haus", 230)])).unwrap();
    let followed = ask(&mut engine, Question::Rank, "das\th a u s");
    assert!(followed.starts_with("1\nHaus\t"), "{followed}");
    let score = |answer: &str| answer.lines().nth(1).unwrap().split('\t').nth(2).unwrap().parse::<f64>().unwrap();
    assert!(score(&followed) < score(&alone) - 0.01, "{followed} {alone}");
    assert!(ask(&mut engine, Question::Rank, "der\th a u s").starts_with("0\n"));
    assert!(ask(&mut engine, Question::Rank, "\th a u s").starts_with("0\n"));
}

#[test]
fn files_that_are_no_tables_are_refused() {
    let mut engine = german();
    let good = pairs(&[("das", 1)]);
    for bad in
        [&[][..], &good[..11], &good[..good.len() - 1], &numbers(&[1, 0, 1]), &numbers(&[0x4b43_5250, u32::MAX, 1])]
    {
        assert_eq!(engine.attach(Table::Pairs, bad), None);
    }
    assert_eq!(engine.attach(Table::Characters, &[]), None);
    assert_eq!(engine.attach(Table::Characters, &[1, 2, 3]), None);
    assert_eq!(engine.answer(Question::Convert, "ni\tn i"), None);
    assert!(Table::try_from(2).is_err() && Question::try_from(15).is_err());
}

fn chinese() -> Engine {
    let mut engine = german();
    let lines = "*m\tma 吗 60\n*n\tni 你 60\n*nh\tni'hao 你好 90\n*x\txian 先 80\n*xa\txi'an 西安 100\nhao\thao 好 70\nma\tma 吗 60\nni\tni 你 60\nnihao\tni'hao 你好 90\nxian\txian 先 80\txi'an 西安 100";
    engine.attach(Table::Characters, &table(lines)).unwrap();
    engine
}

fn converted(typed: &str) -> String {
    let taps: Vec<String> = typed.chars().filter(char::is_ascii_lowercase).map(String::from).collect();
    ask(&mut chinese(), Question::Convert, &format!("{typed}\t{}", taps.join(" ")))
}

#[test]
fn letters_become_the_likeliest_characters() {
    assert_eq!(converted("nihaoma"), "你好吗\t7\t0\n你好\t5\t0\n你\t2\t0\n");
    assert_eq!(converted("xian"), "先\t4\t0\n西安\t4\t0\n");
    assert_eq!(converted("xi'an"), "西安\t5\t0\n");
    assert_eq!(converted("niha"), "你好\t4\t0\n你\t2\t0\n");
    assert_eq!(converted("nh"), "你好\t2\t0\n");
    assert_eq!(converted("ni'"), "你\t3\t0\n你好\t3\t0\n");
    assert_eq!(converted("q"), "");
}

#[test]
fn a_prepared_answer_is_the_same_and_a_change_of_the_words_drops_it() {
    let mut engine = german();
    let text = "\tz o r g b l s t";
    assert_eq!(ask(&mut engine, Question::IsReady, ""), "1");
    let direct = ask(&mut engine, Question::Rank, text);
    ask(&mut engine, Question::Prepare, &format!("5 {text}"));
    while ask(&mut engine, Question::IsReady, "") == "0" {
        std::thread::yield_now();
    }
    assert_eq!(ask(&mut engine, Question::Rank, text), direct);
    ask(&mut engine, Question::Prepare, &format!("5 {text}"));
    ask(&mut engine, Question::Learn, "zorgblat\tZorgblat");
    assert_eq!(ranked(&mut engine, text)[0], "Zorgblat");
    ask(&mut engine, Question::Prepare, "5 \th a u s");
    assert_eq!(ranked(&mut engine, text)[0], "Zorgblat");
    assert_eq!(ranked(&mut engine, "\th a u s")[0], "Haus");
}

#[test]
fn only_questions_about_words_can_be_prepared() {
    let mut engine = german();
    for text in ["", "5", "99 x", "x x"] {
        assert_eq!(engine.answer(Question::Prepare, text), None, "{text}");
    }
    ask(&mut engine, Question::Prepare, "8 zorg\tzorg");
    assert_eq!(ask(&mut engine, Question::SpellOwn, "zorg"), "");
}

#[test]
fn the_score_after_a_previous_word_mixes_both_frequencies() {
    let file = pairs(&[("das", 1), ("haus", 1), ("das haus", 230), ("haus nicht", 120)]);
    let (pairs, lexicon) = (WordPairs::open(&file).unwrap(), Lexicon::open(GERMAN).unwrap());
    // A pair, a word that never follows, two words by both of their pairs, and a word of the user.
    for (word, cost, score, wanted) in [
        ("Haus", 0.25, 0.5, 0.331826492797),
        ("nicht", 0.25, 0.5, 0.649657842847),
        ("Haus nicht", 0.5, 0.75, 0.752373041797),
        ("Kaiju", 0.25, 0.5, 0.500000000000),
    ] {
        let candidate = Candidate { word: word.into(), key: word.to_lowercase(), cost, score };
        let ranked = pairs.in_context(&candidate, "das", &lexicon);
        assert!((ranked.score - wanted).abs() < 1e-9, "{word}: {} {wanted}", ranked.score);
        assert_eq!(ranked.word, word);
    }
}

#[test]
fn a_prepared_answer_belongs_to_its_question() {
    let mut engine = german();
    ask(&mut engine, Question::Prepare, "0 haus");
    assert_ne!(ask(&mut engine, Question::Frequency, "haus"), "Haus");
    ask(&mut engine, Question::Prepare, "0 haus");
    assert_eq!(ask(&mut engine, Question::Spell, "haus"), "Haus");
}

#[test]
fn a_word_that_never_follows_counts_less_when_frequencies_differ_little() {
    let pairs = WordPairs::open(&pairs_with(&[("das", 1), ("das haus", 230)], 60)).unwrap();
    let candidate = Candidate { word: "nicht".into(), key: "nicht".into(), cost: 0.25, score: 0.5 };
    let ranked = pairs.in_context(&candidate, "das", &Lexicon::open(GERMAN).unwrap());
    assert!((ranked.score - 1.546578428466).abs() < 1e-9, "{}", ranked.score);
}

#[test]
fn the_rarest_word_of_a_dictionary_is_known() {
    // Two nodes, the root and "a" with the frequency 1.
    let mut file = numbers(&[0x4b43_4c46, 2, 1, 0, 1, 2, 2]);
    file.extend([0, 0, 0, 1, 1, 1, 0, 0]);
    file.extend(table("a"));
    let mut engine = Engine::open(&file, KEYS).unwrap();
    assert_eq!(ask(&mut engine, Question::Spell, "a"), "a");
    assert_eq!(ask(&mut engine, Question::NextLetters, ""), "a 1\n");
}

#[test]
fn a_dictionary_without_a_root_is_refused() {
    for symbols in [&[][..], &['a']] {
        let mut file = numbers(&[0x4b43_4c46, 0, symbols.len() as u32, 0, 0]);
        file.extend(table(&symbols.iter().collect::<String>()));
        assert!(matches!(Engine::open(&file, KEYS), Err(LoadError::Damaged)));
    }
    let root_only = numbers(&[0x4b43_4c46, 1, 0, 0, 1, 1, 0]);
    assert!(ranked(&mut Engine::open(&root_only, KEYS).unwrap(), "\ta").is_empty());
}

#[test]
fn a_replaced_search_does_not_change_the_answers_after_it() {
    let mut engine = german();
    let wanted = ranked(&mut engine, "\th a u s");
    for letters in ["s t r a s s e", "h a u s z e i t", "z o r g b l a t"] {
        ask(&mut engine, Question::Prepare, &format!("5 \t{letters}"));
    }
    ask(&mut engine, Question::Learn, "zorg\tzorg");
    assert_eq!(ranked(&mut engine, "\th a u s"), wanted);
}

#[test]
fn a_word_that_only_sentences_need_starts_no_german_compound() {
    let mut engine = german();
    for joined in ["dashaus", "ichgehen", "undstraße", "nichtessen", "dassenbahn"] {
        assert_eq!(ask(&mut engine, Question::SpellCompound, joined), "", "{joined}");
    }
    // Other short words do, and the same letters can stand inside a compound.
    for (compound, spelled) in [
        ("überfahren", "überfahren"),
        ("zwischenzeit", "Zwischenzeit"),
        ("haustür", "Haustür"),
        ("rasenbahn", "Rasenbahn"),
        ("überdashaus", "Überdashaus"),
    ] {
        assert_eq!(ask(&mut engine, Question::SpellCompound, compound), spelled);
    }
}

/// The keys of a German phone, each moved to the right by some key widths.
fn qwertz(moved: f32) -> Vec<(char, String)> {
    let row = |(y, letters): (usize, &'static str)| {
        let left = 0.75 * y as f32 + moved;
        letters.chars().enumerate().map(move |(x, letter)| (letter, format!("{letter},{},{y}", x as f32 + left)))
    };
    ["qwertzuiopü", "asdfghjklöä", "yxcvbnm"].into_iter().enumerate().flat_map(row).collect()
}

/// The best word for letters that were touched that far to the right of the middle of their keys.
fn best_for(typed: &str, beside: f32) -> Option<String> {
    let keys = qwertz(0.0).into_iter().map(|(_, key)| key).collect::<Vec<_>>().join(" ");
    let places = qwertz(beside);
    let taps: Vec<String> = typed
        .chars()
        .filter_map(|letter| places.iter().find(|place| place.0 == letter))
        .map(|place| place.1.clone())
        .collect();
    ranked(&mut Engine::open(GERMAN, &keys).unwrap(), &format!("\t{}", taps.join(" "))).into_iter().next()
}

#[test]
fn exactly_typed_words_win_over_more_common_ones_without_their_space() {
    for (typed, beside, wanted) in [
        // "Gast" and "für" are more common and begin beside the typed letter.
        ("hastdu", 0.0, "hast du"),
        ("duhast", 0.0, "du hast"),
        ("lastdu", 0.0, "Last du"),
        ("türgehen", 0.38, "Tür gehen"),
        // Too rare to be meant.
        ("rastdu", 0.0, "Gast du"),
        // A single word with one letter missing is about as likely as a pair with a rarer word.
        ("lasthof", 0.0, "Lasthofs"),
        ("kosthof", 0.0, "Kost Hof"),
        // An additional letter costs as much as the space and the margin, and then the single word stays.
        ("maschiene", 0.0, "Maschine"),
        ("gasthais", 0.0, "Gast Haus"),
        // The dictionary contains "e", but one letter alone is no word.
        ("ehaus", 0.0, "Haus"),
    ] {
        assert_eq!(best_for(typed, beside).as_deref(), Some(wanted), "{typed}");
    }
}
