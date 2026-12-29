//! The C interface of the engine, for the phones and for WebAssembly.
//! Calls must come from one thread; every pointer is only read during the call that receives it.
use flicky_core::engine::{Engine, Question, Table};
use std::cell::RefCell;
use std::panic::{AssertUnwindSafe, catch_unwind};

const FAILED: i32 = -1;

#[derive(Default)]
struct State {
    engines: Vec<Option<Engine>>,
    answer: String,
}

thread_local! {
    static STATE: RefCell<State> = RefCell::default();
}

/// Runs a call; a failure inside the engine gives the fallback and never unwinds into the caller.
fn guarded<T>(fallback: T, call: impl FnOnce(&mut State) -> Option<T>) -> T {
    let result = catch_unwind(AssertUnwindSafe(|| STATE.with_borrow_mut(call)));
    result.ok().flatten().unwrap_or(fallback)
}

/// # Safety
/// `data` must point to `length` readable bytes that stay unchanged during the call.
unsafe fn bytes<'a>(data: *const u8, length: usize) -> &'a [u8] {
    if data.is_null() || length == 0 {
        return &[];
    }
    // SAFETY: the caller promises `length` readable, unchanged bytes.
    unsafe { std::slice::from_raw_parts(data, length) }
}

/// Memory a WebAssembly host fills before a call; release it with flicky_free.
#[unsafe(no_mangle)]
pub extern "C" fn flicky_alloc(length: usize) -> *mut u8 {
    Box::into_raw(vec![0_u8; length].into_boxed_slice()).cast()
}

/// # Safety
/// `data` and `length` must come from one flicky_alloc call that was not released before.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn flicky_free(data: *mut u8, length: usize) {
    // SAFETY: the caller passes back exactly what flicky_alloc gave out.
    drop(unsafe { Box::from_raw(std::ptr::slice_from_raw_parts_mut(data, length)) });
}

/// Opens a dictionary for a key layout and returns its number, or -1 when the file is not usable.
///
/// # Safety
/// Both pointers must be readable for their lengths during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn flicky_open(dictionary: *const u8, size: usize, keys: *const u8, keys_length: usize) -> i32 {
    // SAFETY: passed on from this function's contract.
    let (dictionary, keys) = unsafe { (bytes(dictionary, size), bytes(keys, keys_length)) };
    guarded(FAILED, |state| {
        let engine = Engine::open(dictionary, std::str::from_utf8(keys).ok()?).ok()?;
        let free = state.engines.iter().position(Option::is_none);
        let number = free.unwrap_or(state.engines.len());
        if free.is_none() {
            state.engines.push(None);
        }
        state.engines[number] = Some(engine);
        i32::try_from(number).ok()
    })
}

/// Gives a dictionary a table of word pairs (0) or of characters (1); returns 0, or -1 when the file is not usable.
///
/// # Safety
/// `data` must be readable for `size` bytes during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn flicky_attach(number: u32, table: u32, data: *const u8, size: usize) -> i32 {
    // SAFETY: passed on from this function's contract.
    let file = unsafe { bytes(data, size) };
    guarded(FAILED, |state| {
        let engine = state.engines.get_mut(number as usize)?.as_mut()?;
        engine.attach(Table::try_from(table).ok()?, file).map(|()| 0)
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn flicky_close(number: u32) {
    guarded((), |state| {
        *state.engines.get_mut(number as usize)? = None;
        Some(())
    });
}

/// Answers a question about UTF-8 text and returns the length of the answer at flicky_answer, or -1.
///
/// # Safety
/// `text` must be readable for `length` bytes during the call.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn flicky_ask(number: u32, question: u32, text: *const u8, length: usize) -> i32 {
    // SAFETY: passed on from this function's contract.
    let text = unsafe { bytes(text, length) };
    guarded(FAILED, |state| {
        let engine = state.engines.get_mut(number as usize)?.as_mut()?;
        state.answer = engine.answer(Question::try_from(question).ok()?, std::str::from_utf8(text).ok()?)?;
        i32::try_from(state.answer.len()).ok()
    })
}

/// The UTF-8 answer of the last flicky_ask; valid until the next one.
#[unsafe(no_mangle)]
pub extern "C" fn flicky_answer() -> *const u8 {
    STATE.with_borrow(|state| state.answer.as_ptr())
}
