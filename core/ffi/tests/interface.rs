use flicky_ffi::{flicky_alloc, flicky_answer, flicky_ask, flicky_attach, flicky_close, flicky_free, flicky_open};

const GERMAN: &[u8] = include_bytes!("../../tests/german.dict");
const KEYS: &[u8] = "s,1.5,1.5 t,4.5,0.5 r,3.5,0.5 a,0.5,1.5 e,2.5,0.5".as_bytes();
const SPELL: u32 = 0;
const SUGGEST: u32 = 3;

fn open(dictionary: &[u8], keys: &[u8]) -> i32 {
    // SAFETY: both slices live during the call.
    unsafe { flicky_open(dictionary.as_ptr(), dictionary.len(), keys.as_ptr(), keys.len()) }
}

fn opened() -> u32 {
    open(GERMAN, KEYS).try_into().expect("the dictionary opens")
}

/// The answer as the phone reads it, or None when the call reports a failure.
fn ask(number: u32, question: u32, text: &[u8]) -> Option<String> {
    // SAFETY: the slice lives during the call.
    let length = unsafe { flicky_ask(number, question, text.as_ptr(), text.len()) };
    let length = usize::try_from(length).ok()?;
    // SAFETY: the interface promises this many readable bytes until the next call.
    let answer = unsafe { std::slice::from_raw_parts(flicky_answer(), length) };
    Some(String::from_utf8(answer.to_vec()).expect("answers are UTF-8"))
}

#[test]
fn a_dictionary_answers_until_it_is_closed() {
    let number = opened();
    assert_eq!(ask(number, SPELL, "straße".as_bytes()).as_deref(), Some("Straße"));
    assert_eq!(ask(number, SPELL, b"zzz").as_deref(), Some(""));
    assert!(ask(number, SUGGEST, b"s t r a s s e").unwrap().starts_with("Straße\t"));
    flicky_close(number);
    assert_eq!(ask(number, SPELL, "straße".as_bytes()), None);
}

#[test]
fn closing_one_dictionary_leaves_the_others_and_frees_its_number() {
    let (first, second) = (opened(), opened());
    assert_ne!(first, second);
    flicky_close(first);
    flicky_close(first);
    flicky_close(u32::MAX);
    assert_eq!(ask(second, SPELL, b"haus").as_deref(), Some("Haus"));
    assert_eq!(opened(), first);
    assert_eq!(ask(first, SPELL, b"haus").as_deref(), Some("Haus"));
}

#[test]
fn unusable_input_reports_a_failure_and_the_next_call_works() {
    let number = opened();
    let broken = [b'h', 0xff];
    assert_eq!(open(b"not a dictionary", KEYS), -1);
    assert_eq!(open(GERMAN, &broken), -1);
    // SAFETY: a null pointer stands for an empty text.
    assert_eq!(unsafe { flicky_open(std::ptr::null(), 0, KEYS.as_ptr(), KEYS.len()) }, -1);
    assert_eq!(ask(number, SPELL, &broken), None);
    assert_eq!(ask(number, 5, b"haus"), None);
    assert_eq!(ask(number + 1, SPELL, b"haus"), None);
    assert_eq!(ask(number, SPELL, b"haus").as_deref(), Some("Haus"));
}

#[test]
fn a_table_belongs_to_an_open_dictionary() {
    let attach = |number: u32, table: u32, file: &[u8]| {
        // SAFETY: the slice lives during the call.
        unsafe { flicky_attach(number, table, file.as_ptr(), file.len()) }
    };
    let file: Vec<u8> = "ni\tni 你 60".encode_utf16().flat_map(u16::to_le_bytes).collect();
    let number = opened();
    assert_eq!(ask(number, 6, b"ni\tn i"), None);
    assert_eq!(attach(number, 1, &file), 0);
    assert_eq!(ask(number, 6, b"ni\tn i").as_deref(), Some("你\t2\t0\n"));
    assert_eq!([attach(number, 0, &file), attach(number, 2, &file), attach(number + 9, 1, &file)], [-1; 3]);
}

#[test]
fn lent_memory_is_writable_and_can_be_returned() {
    for length in [0, 1, 70_000] {
        let data = flicky_alloc(length);
        // SAFETY: the block has this length and is returned once.
        unsafe {
            std::slice::from_raw_parts_mut(data, length).fill(7);
            flicky_free(data, length);
        }
    }
}
