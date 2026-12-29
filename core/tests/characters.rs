use flicky_core::characters::CharacterBook;
use std::collections::BTreeMap;

type Entry<'a> = (&'a str, &'a str, u32);

/// A table of (characters, spelling, cost), as scripts/characters.ts packs it.
fn book(words: &[Entry], has_syllables: bool) -> CharacterBook {
    let mut rows: BTreeMap<String, Vec<Entry>> = BTreeMap::new();
    for &word in words {
        rows.entry(word.1.replace('\'', "")).or_default().push(word);
        if has_syllables {
            let first: String = word.1.split('\'').filter_map(|syllable| syllable.chars().next()).collect();
            rows.entry(format!("*{first}")).or_default().push(word);
        }
    }
    let line = |(key, mut row): (String, Vec<Entry>)| {
        row.sort_by_key(|word| word.2);
        let entries: Vec<String> =
            row.iter().map(|(text, spelling, cost)| format!("{spelling} {text} {cost}")).collect();
        format!("{key}\t{}", entries.join("\t"))
    };
    let lines: Vec<String> = rows.into_iter().map(line).collect();
    CharacterBook::open(&lines.join("\n").encode_utf16().flat_map(u16::to_le_bytes).collect::<Vec<u8>>()).unwrap()
}

const CHINESE: [Entry; 6] = [
    ("你", "ni", 60),
    ("好", "hao", 70),
    ("你好", "ni'hao", 90),
    ("先", "xian", 80),
    ("西安", "xi'an", 100),
    ("吗", "ma", 60),
];

/// Each meaning with the number of letters it uses, and a star when other letters were read.
fn all(book: &CharacterBook, typed: &str, repairs: &[&str]) -> Vec<String> {
    let found = book.convert(typed, || repairs.iter().map(|&repair| repair.to_owned()).collect());
    found.iter().map(|one| format!("{}{}{}", one.text, one.used, if one.is_repaired { "*" } else { "" })).collect()
}

#[test]
fn the_meanings_of_all_letters_come_first_then_those_of_fewer_letters() {
    let book = book(&CHINESE, true);
    for (typed, wanted) in [
        ("nihaoma", &["你好吗7", "你好5", "你2"][..]),
        ("ni'hao", &["你好6", "你3"]),
        ("xi'anma", &["西安吗7", "西安5"]),
        ("xian", &["先4", "西安4"]),
        ("n", &["你1"]),
        ("nh", &["你好2"]),
        ("niha", &["你好4", "你2"]),
        ("x", &["先1"]),
        ("q", &[]),
    ] {
        assert_eq!(all(&book, typed, &[]), wanted, "{typed}");
    }
}

#[test]
fn a_separator_inside_a_word_must_be_where_a_syllable_of_it_ends() {
    let book = book(&CHINESE, true);
    assert!(all(&book, "n'ihao", &[]).is_empty());
    assert_eq!(all(&book, "xi'an", &[]), ["西安5"]);
    assert_eq!(all(&book, "maxi'an", &[]), ["吗西安7", "吗2"]);
    assert_eq!(all(&book, "maxia'n", &[]), ["吗2"]);
    assert_eq!(all(&book, "maxi'an'ni", &[])[0], "吗西安你10");
}

#[test]
fn a_mark_between_first_letters_changes_nothing() {
    let words = [
        ("你好", "ni'hao", 90),
        ("你好吗", "ni'hao'ma", 95),
        ("嗯", "n", 20),
        ("下", "xia", 10),
        ("西安", "xi'an", 100),
    ];
    let book = book(&words, true);
    for (typed, wanted) in [
        ("nh", "你好2"),
        ("n'h", "你好3"),
        ("nˊhˇ", "你好4"),
        ("n'hm", "你好吗4"),
        ("nh'm", "你好吗4"),
        ("x'a", "西安3"),
    ] {
        assert_eq!(all(&book, typed, &[])[0], wanted, "{typed}");
    }
    assert_eq!(all(&book, "xia", &[])[0], "下3");
    assert_eq!(all(&book, "xi'a", &[])[0], "西安4");
}

#[test]
fn words_whose_syllables_end_at_the_marks_come_before_more_common_ones() {
    let words =
        [("手機", "ㄕㄡ'ㄐㄧ", 50), ("設計", "ㄕㄜ'ㄐㄧ", 60), ("時間", "ㄕ'ㄐㄧㄢ", 70), ("世界", "ㄕ'ㄐㄧㄝ", 80)];
    let book = book(&words, true);
    assert_eq!(all(&book, "ㄕㄐ", &[]), ["手機2", "設計2", "時間2", "世界2"]);
    assert_eq!(all(&book, "ㄕˋㄐ", &[]), ["時間3", "世界3", "手機3", "設計3"]);
}

#[test]
fn the_last_line_of_a_table_is_read_to_its_end() {
    assert_eq!(all(&book(&[("末", "zz", 5)], false), "zz", &[]), ["末2"]);
}

#[test]
fn an_unfinished_word_after_finished_ones_is_completed_with_the_cheapest_whole() {
    let book = book(&CHINESE, true);
    assert_eq!(all(&book, "nihaom", &[]), ["你好吗6", "你好5", "你2"]);
    assert_eq!(all(&book, "mani", &[]), ["吗你4", "吗2"]);
}

#[test]
fn other_spellings_are_read_only_when_the_letters_mean_nothing() {
    let book = book(&CHINESE, true);
    assert_eq!(all(&book, "nihso", &["nihao"])[0], "你好5*");
    assert!(all(&book, "nihao", &["xian"]).iter().all(|one| !one.ends_with('*')));
    book.convert("nihao", || panic!("the search for other spellings is slow"));
}

#[test]
fn likelier_letters_of_the_same_number_replace_typed_ones_only_when_these_mean_little() {
    let words = [
        ("甲", "a", 100),
        ("乙", "b", 100),
        ("丙", "cd", 136),
        ("丁", "ef", 135),
        ("戊", "cde", 10),
        ("己", "ab", 250),
    ];
    let book = book(&words, false);
    for (typed, repair, wanted) in [
        ("ba", "cd", "乙甲2"),
        ("ba", "ef", "丁2*"),
        ("ba", "cde", "乙甲2"),
        ("zz", "cde", "戊2*"),
        ("ab", "ef", "甲乙2"),
    ] {
        assert_eq!(all(&book, typed, &[repair])[0], wanted, "{typed} {repair}");
    }
}

#[test]
fn equal_costs_give_the_longer_word_and_rare_unfinished_words_give_way_to_likelier_letters() {
    let words = [
        ("甲", "a", 100),
        ("乙", "b", 100),
        ("己", "ab", 200),
        ("庚", "ghi", 300),
        ("辛", "ef", 10),
        ("壬", "xyz", 320),
        ("癸", "aghi", 400),
    ];
    let book = book(&words, false);
    assert_eq!(all(&book, "ab", &[]), ["己2", "甲1"]);
    assert_eq!(all(&book, "gh", &["ef"])[0], "庚2");
    assert_eq!(all(&book, "agh", &[])[0], "癸3");
    assert_eq!(all(&book, "bgh", &["xyz"])[0], "壬3*");
    assert_eq!(all(&book, "'ab", &[])[0], "己3");
}

#[test]
fn a_file_that_is_no_text_is_refused() {
    assert!(CharacterBook::open(&[]).is_none());
    assert!(CharacterBook::open(&[b'a', 0, b'b']).is_none());
}

#[test]
fn another_spelling_gives_all_its_words() {
    let book = book(&[("丙", "cd", 10), ("丁", "cd", 20)], false);
    assert_eq!(all(&book, "zz", &["cd"]), ["丙2*", "丁2*"]);
}

#[test]
fn a_line_without_letters_means_nothing() {
    let book = book(&[("空", "", 1), ("你", "ni", 60)], false);
    assert_eq!(all(&book, "ni", &[]), ["你2"]);
}
