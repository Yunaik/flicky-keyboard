use crate::characters::CharacterBook;
use crate::compound::spell_compound;
use crate::lexicon::{Lexicon, LoadError};
use crate::next::{Following, OwnPairs};
use crate::pairs::{Ranked, WordPairs};
use crate::personal::Personal;
use crate::search::{Candidate, PRICES, Searcher};
use crate::touch::{KeyCenter, Tap, TouchModel};
use crate::words::Words;
use std::fmt::{Display, Write};
use std::sync::{Arc, PoisonError, RwLock, Weak};
use std::thread::{Builder, JoinHandle};

/// Other spellings that are tried for letters without a meaning.
const MOST_REPAIRS: usize = 3;

/// What a caller can ask; the numbers are part of the interface to the app. Words are in small letters.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Question {
    /// A word; answers its normal spelling, or nothing.
    Spell,
    /// As Spell, and also accepts German compounds of known words.
    SpellCompound,
    /// A prefix; answers one "letter frequency" line per letter that can follow; the dictionary comes after the user's words.
    NextLetters,
    /// Taps as "letter,x,y" separated by spaces, or a letter alone; answers "word\tcost\tscore" lines, best first.
    Suggest,
    /// A word; answers how common it is from 1 to 255, or 0.
    Frequency,
    /// "previous\ttaps"; answers "1" when word pairs know the previous word, else "0", and then lines as Suggest that
    /// also have the user's words.
    Rank,
    /// "letters\ttaps"; answers "characters\tused\trepaired" lines, best first.
    Convert,
    /// A word; answers how the user spells it, or nothing for a word that is not the user's own.
    SpellOwn,
    /// "small letters\tword" lines that become the user's own words.
    Learn,
    /// A line as for Learn; the word is no longer the user's own.
    Forget,
    /// Key centers as "letter,x,y" separated by spaces, after the layout changed.
    MoveKeys,
    /// "number text" of a question that will be asked soon; the search for its answer starts in the background.
    Prepare,
    /// Answers "1" when the prepared answer is there or when nothing is prepared, else "0".
    IsReady,
    /// A word, or "^" for the start of a sentence; answers the words that often follow, one per line, best first.
    NextWords,
    /// "hash times" lines: how often the user wrote the pair of words with that hash.
    LearnPairs,
}

const QUESTIONS: [Question; 15] = [
    Question::Spell,
    Question::SpellCompound,
    Question::NextLetters,
    Question::Suggest,
    Question::Frequency,
    Question::Rank,
    Question::Convert,
    Question::SpellOwn,
    Question::Learn,
    Question::Forget,
    Question::MoveKeys,
    Question::Prepare,
    Question::IsReady,
    Question::NextWords,
    Question::LearnPairs,
];

impl TryFrom<u32> for Question {
    type Error = u32;

    fn try_from(number: u32) -> Result<Self, u32> {
        QUESTIONS.get(number as usize).copied().ok_or(number)
    }
}

/// A file that a language has beside its dictionary.
#[derive(Clone, Copy)]
pub enum Table {
    Pairs,
    Characters,
}

impl TryFrom<u32> for Table {
    type Error = u32;

    fn try_from(number: u32) -> Result<Self, u32> {
        match number {
            0 => Ok(Self::Pairs),
            1 => Ok(Self::Characters),
            other => Err(other),
        }
    }
}

/// The words of one language on one key layout.
struct Books {
    keys: Vec<KeyCenter>,
    lexicon: Lexicon,
    lexicon_touch: TouchModel,
    personal: Personal,
    personal_touch: TouchModel,
    pairs: Option<WordPairs>,
    own_pairs: OwnPairs,
    characters: Option<CharacterBook>,
}

fn parse_point(text: &str) -> Option<Tap> {
    let mut letters = text.chars();
    let letter = letters.next()?;
    let (x, y) = letters.as_str().strip_prefix(',')?.split_once(',')?;
    Some(Tap { letter, x: x.parse().ok()?, y: y.parse().ok()? })
}

fn parse_keys(text: &str) -> Vec<KeyCenter> {
    text.split(' ').filter_map(parse_point).map(|p| KeyCenter { letter: p.letter, x: p.x, y: p.y }).collect()
}

fn write_words(answer: &mut String, words: impl Iterator<Item = (impl Display, impl Display, impl Display)>) {
    for (word, cost, score) in words {
        // Writing to a String cannot fail.
        let _ = writeln!(answer, "{word}\t{cost}\t{score}");
    }
}

fn next_letters(words: &impl Words, prefix: &str) -> String {
    let next = words.next_symbols(prefix).into_iter();
    next.map(|(symbol, best)| format!("{} {best}\n", words.symbols()[symbol as usize])).collect()
}

impl Books {
    /// Answers questions that change nothing; None for the others.
    fn answer(&self, question: Question, text: &str, wanted: &Weak<()>) -> Option<String> {
        match question {
            Question::Spell | Question::SpellCompound | Question::SpellOwn => {
                Some(self.spelling(question, text).unwrap_or_default())
            }
            Question::NextLetters => Some(next_letters(&self.personal, text) + &next_letters(&self.lexicon, text)),
            Question::Frequency => Some(self.lexicon.frequency(&text.to_lowercase()).to_string()),
            Question::NextWords => Some(self.next_words(text).join("\n")),
            _ => self.search_answer(question, text, wanted),
        }
    }

    fn next_words(&self, previous: &str) -> Vec<String> {
        let following = Following { pairs: self.pairs.as_ref(), own: &self.own_pairs };
        following.next_words(previous, &self.personal, &self.lexicon)
    }

    fn spelling(&self, question: Question, text: &str) -> Option<String> {
        match question {
            Question::SpellOwn => self.personal.lookup(text),
            Question::SpellCompound => self.lexicon.lookup(text).or_else(|| spell_compound(text, &self.lexicon)),
            _ => self.lexicon.lookup(text),
        }
    }

    fn search_answer(&self, question: Question, text: &str, wanted: &Weak<()>) -> Option<String> {
        match question {
            Question::Suggest => {
                let mut answer = String::new();
                write_words(&mut answer, self.suggest(text, wanted).iter().map(|one| (&one.word, one.cost, one.score)));
                Some(answer)
            }
            Question::Rank => Some(self.rank(text.split_once('\t')?, wanted)),
            Question::Convert => self.convert(text.split_once('\t')?, wanted),
            _ => None,
        }
    }

    fn search(&self, words: &impl Words, touch: &TouchModel, taps: &str, wanted: &Weak<()>) -> Vec<Candidate> {
        let read = |point: &str| parse_point(point).or_else(|| Some(touch.centered(point.chars().next()?)));
        let taps: Vec<Tap> = taps.split(' ').filter_map(read).collect();
        Searcher::new(words, PRICES, Weak::clone(wanted)).search(words, touch, &taps)
    }

    fn suggest(&self, taps: &str, wanted: &Weak<()>) -> Vec<Candidate> {
        self.search(&self.lexicon, &self.lexicon_touch, taps, wanted)
    }

    /// The user's words and those of the dictionary, judged with the word before them.
    fn rank(&self, (previous, taps): (&str, &str), wanted: &Weak<()>) -> String {
        let mut found = self.search(&self.personal, &self.personal_touch, taps, wanted);
        found.extend(self.suggest(taps, wanted));
        found.sort_by(|a, b| a.score.total_cmp(&b.score));
        let pairs = self.pairs.as_ref().filter(|pairs| !previous.is_empty() && pairs.knows(previous));
        let mut answer = String::from(if pairs.is_some() { "1\n" } else { "0\n" });
        let Some(pairs) = pairs else {
            write_words(&mut answer, found.iter().map(|one| (&one.word, one.cost, one.score)));
            return answer;
        };
        let mut ranked: Vec<Ranked> = found.iter().map(|one| pairs.in_context(one, previous, &self.lexicon)).collect();
        ranked.sort_by(|a, b| a.score.total_cmp(&b.score));
        write_words(&mut answer, ranked.iter().map(|one| (&one.word, one.cost, one.score)));
        answer
    }

    fn convert(&self, (letters, taps): (&str, &str), wanted: &Weak<()>) -> Option<String> {
        let repairs =
            || self.suggest(taps, wanted).iter().take(MOST_REPAIRS).map(|one| one.word.replace(' ', "")).collect();
        let found = self.characters.as_ref()?.convert(letters, repairs);
        Some(found.iter().map(|one| format!("{}\t{}\t{}\n", one.text, one.used, u8::from(one.is_repaired))).collect())
    }

    fn move_keys(&mut self, keys: Vec<KeyCenter>) {
        self.lexicon_touch = TouchModel::new(keys.clone(), &self.lexicon);
        self.personal_touch = TouchModel::new(keys.clone(), &self.personal);
        self.keys = keys;
    }

    /// None when the question or its text does not fit.
    fn change(&mut self, question: Question, text: &str) -> Option<()> {
        match question {
            Question::Learn => self.change_own(text, true),
            Question::Forget => self.change_own(text, false),
            Question::LearnPairs => self.own_pairs.learn(text),
            Question::MoveKeys => {
                self.move_keys(parse_keys(text));
                Some(())
            }
            _ => None,
        }
    }

    /// Changes the user's words; None when a line has no word.
    fn change_own(&mut self, lines: &str, is_known: bool) -> Option<()> {
        let letters = self.personal.symbols().len();
        let changed = lines.lines().try_for_each(|line| {
            let (key, word) = line.split_once('\t')?;
            if is_known {
                self.personal.learn(key, word);
            } else {
                self.personal.forget(key, word);
            }
            Some(())
        });
        // Also after a refused line, because the words before it are learned.
        if self.personal.symbols().len() != letters {
            self.personal_touch = TouchModel::new(self.keys.clone(), &self.personal);
        }
        changed
    }
}

/// An answer that is searched for before it is asked.
struct Ahead {
    question: Question,
    text: String,
    answer: Result<Option<String>, JoinHandle<Option<String>>>,
    /// A replaced search ends early without it, because learning a word waits for every search that runs.
    _wanted: Arc<()>,
}

impl Ahead {
    fn is_for(&self, question: Question, text: &str) -> bool {
        self.question == question && self.text == text
    }
}

/// Answers questions about the words of one language; long searches can run in the background.
pub struct Engine {
    books: Arc<RwLock<Books>>,
    ahead: Option<Ahead>,
}

impl Engine {
    /// Opens a dictionary for keys given as "letter,x,y" separated by spaces.
    pub fn open(dictionary: &[u8], keys: &str) -> Result<Self, LoadError> {
        let (lexicon, personal, keys) = (Lexicon::open(dictionary)?, Personal::default(), parse_keys(keys));
        let books = Books {
            lexicon_touch: TouchModel::new(keys.clone(), &lexicon),
            personal_touch: TouchModel::new(keys.clone(), &personal),
            keys,
            lexicon,
            personal,
            pairs: None,
            own_pairs: OwnPairs::default(),
            characters: None,
        };
        Ok(Self { books: Arc::new(RwLock::new(books)), ahead: None })
    }

    /// Adds a table, or gives None when the file is not usable.
    pub fn attach(&mut self, table: Table, file: &[u8]) -> Option<()> {
        match table {
            Table::Pairs => {
                let pairs = WordPairs::open(file)?;
                self.change(|books| books.pairs = Some(pairs));
            }
            Table::Characters => {
                let characters = CharacterBook::open(file)?;
                self.change(|books| books.characters = Some(characters));
            }
        }
        Some(())
    }

    /// None when the question does not fit its text or this language.
    pub fn answer(&mut self, question: Question, text: &str) -> Option<String> {
        match question {
            Question::Learn | Question::Forget | Question::MoveKeys | Question::LearnPairs => {
                self.change(|books| books.change(question, text)).map(|()| String::new())
            }
            Question::Prepare => self.prepare(text).map(|()| String::new()),
            Question::IsReady => Some(u8::from(self.is_ready()).to_string()),
            _ => self.take_ahead(question, text).unwrap_or_else(|| {
                let wanted = Arc::new(());
                let books = self.books.read().unwrap_or_else(PoisonError::into_inner);
                books.answer(question, text, &Arc::downgrade(&wanted))
            }),
        }
    }

    /// Waits for a running search, and drops what was prepared from the words before the change.
    fn change<T>(&mut self, change: impl FnOnce(&mut Books) -> T) -> T {
        self.ahead = None;
        change(&mut self.books.write().unwrap_or_else(PoisonError::into_inner))
    }

    /// Starts the search for "number text"; asking for the one that runs or has ended changes nothing.
    fn prepare(&mut self, text: &str) -> Option<()> {
        let (number, text) = text.split_once(' ')?;
        let question = Question::try_from(number.parse::<u32>().ok()?).ok()?;
        if self.ahead.as_ref().is_some_and(|ahead| ahead.is_for(question, text)) {
            return Some(());
        }
        let wanted = Arc::new(());
        let (books, words, waiting) = (Arc::clone(&self.books), text.to_owned(), Arc::downgrade(&wanted));
        let search = move || books.read().unwrap_or_else(PoisonError::into_inner).answer(question, &words, &waiting);
        // Without threads, as in a browser, the answer is searched for when it is asked.
        let running = Builder::new().name("flicky".into()).spawn(search).ok();
        self.ahead =
            running.map(|running| Ahead { question, text: text.to_owned(), answer: Err(running), _wanted: wanted });
        Some(())
    }

    fn is_ready(&self) -> bool {
        self.ahead.as_ref().is_none_or(|ahead| ahead.answer.as_ref().err().is_none_or(JoinHandle::is_finished))
    }

    /// The prepared answer to this question, after waiting for it, or None when another one was prepared.
    fn take_ahead(&mut self, question: Question, text: &str) -> Option<Option<String>> {
        let ahead = self.ahead.as_mut().filter(|ahead| ahead.is_for(question, text))?;
        // The marker stands in while the thread is joined; a search that failed is tried again by the caller.
        let answer = match std::mem::replace(&mut ahead.answer, Ok(None)) {
            Ok(answer) => Ok(answer),
            Err(running) => running.join(),
        };
        let Ok(answer) = answer else {
            self.ahead = None;
            return None;
        };
        ahead.answer = Ok(answer.clone());
        Some(answer)
    }
}
