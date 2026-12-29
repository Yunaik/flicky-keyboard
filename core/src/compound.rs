use crate::lexicon::Lexicon;
use crate::words::{Words, capitalize};

const SHORTEST_PART: usize = 3;
const MOST_PARTS: usize = 4;
const LINKS: [&str; 6] = ["", "s", "n", "en", "es", "er"];

/// Rarer short words turn typing errors into accidental compounds.
const COMMON_FREQ: u8 = 90;
const SHORTEST_VERB: usize = 5;

/// Words that sentences are built with and that start almost no compound: "derhund" is two words without their space.
const SENTENCE_WORDS: &str = "\
    der die das den dem eine einen einem einer eines kein keine keinen keinem keiner \
    ich sie wir ihr mich dich sich uns euch mir dir ihm ihn ihnen was \
    mein meine meinen meinem meiner dein deine deinen deinem deiner sein seine seinen seinem seiner \
    ihre ihren ihrem ihrer unsere unseren unserem unserer dies diese dieser dieses diesen diesem \
    jede jeder jedes jeden jedem alles etwas viele einige andere anderen jemand niemand \
    und oder denn dass wenn als wie auch noch nur doch sehr nicht immer jetzt warum für vom beim zur \
    bin bist ist sind habe hast hat haben hatte hatten wird werde werden wurde \
    kann kannst können muss musst müssen will willst wollen wollte soll sollte sollen möchte";

fn is_noun(word: &str) -> bool {
    word.chars().next().is_some_and(char::is_uppercase)
}

/// Compounds end in a noun or a longer word, so that "unddas" is not one.
fn can_end(word: &str) -> bool {
    is_noun(word) || word.chars().count() >= SHORTEST_VERB
}

/// Inside a compound the letters of a sentence word belong to other words, as "und" in "fünfundsiebzig".
fn can_start(head: &str) -> bool {
    !SENTENCE_WORDS.split(' ').any(|word| word == head)
}

/// The last part of a German compound in its normal spelling, or None when the text is not a compound.
fn last_part(key: &str, lexicon: &Lexicon, parts_left: usize) -> Option<String> {
    if let Some(whole) = lexicon.lookup(key).filter(|word| lexicon.frequency(key) >= COMMON_FREQ && can_end(word)) {
        return Some(whole);
    }
    if parts_left == 1 {
        return None;
    }
    let splits: Vec<usize> = key.char_indices().map(|(at, _)| at).skip(SHORTEST_PART).collect();
    splits.into_iter().rev().find_map(|at| {
        let (head, tail) = key.split_at(at);
        if lexicon.frequency(head) < COMMON_FREQ || parts_left == MOST_PARTS && !can_start(head) {
            return None;
        }
        let rests = LINKS.iter().filter_map(|link| tail.strip_prefix(link));
        rests
            .filter(|rest| rest.chars().count() >= SHORTEST_PART)
            .find_map(|rest| last_part(rest, lexicon, parts_left - 1))
    })
}

/// Spells a German compound of known words; its case follows the last part.
pub fn spell_compound(text: &str, lexicon: &Lexicon) -> Option<String> {
    let key = text.to_lowercase();
    let last = last_part(&key, lexicon, MOST_PARTS)?;
    Some(if is_noun(&last) { capitalize(&key) } else { key })
}
