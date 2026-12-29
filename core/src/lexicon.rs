use crate::words::{Child, Words, capitalize};
use std::collections::HashMap;
use std::fmt;

const MAGIC: u32 = 0x4b43_4c46;
const HEADER_BYTES: usize = 16;

#[derive(Debug, PartialEq, Eq)]
pub enum LoadError {
    NotADictionary,
    Truncated,
    Damaged,
}

impl fmt::Display for LoadError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            LoadError::NotADictionary => "not a Flicky dictionary",
            LoadError::Truncated => "dictionary is truncated",
            LoadError::Damaged => "dictionary is damaged",
        })
    }
}

impl std::error::Error for LoadError {}

/// One trie node. The fields the search reads together share eight bytes.
#[derive(Clone, Copy)]
struct Node {
    first: u32,
    symbol: u8,
    freq: u8,
    best: u8,
    form: u8,
}

/// A read-only dictionary; the children of node i are nodes first[i] to first[i + 1] - 1.
pub struct Lexicon {
    nodes: Vec<Node>,
    symbols: Vec<char>,
    spellings: HashMap<u32, String>,
}

fn u32_at(bytes: &[u8], at: usize) -> Option<u32> {
    Some(u32::from_le_bytes(bytes.get(at..at + 4)?.try_into().ok()?))
}

fn read_spellings(mut units: &[u16]) -> Option<HashMap<u32, String>> {
    let mut spellings = HashMap::new();
    while let [low, high, length, rest @ ..] = units {
        let (word, tail) = rest.split_at_checked(usize::from(*length))?;
        spellings.insert(u32::from(*low) | u32::from(*high) << 16, String::from_utf16(word).ok()?);
        units = tail;
    }
    units.is_empty().then_some(spellings)
}

/// The sizes in a file's header, checked against its length.
struct Header {
    nodes: usize,
    symbols: usize,
    columns_at: usize,
    units_at: usize,
}

fn read_header(bytes: &[u8]) -> Result<Header, LoadError> {
    if u32_at(bytes, 0) != Some(MAGIC) {
        return Err(LoadError::NotADictionary);
    }
    let size = |at| u32_at(bytes, at).map(|n| n as usize).ok_or(LoadError::Truncated);
    let (nodes, symbols, spelling_units) = (size(4)?, size(8)?, size(12)?);
    let columns_at = HEADER_BYTES + (nodes + 1) * 4;
    let units_at = columns_at + nodes * 4;
    let is_whole = bytes.len() == units_at + (symbols + spelling_units) * 2;
    if is_whole { Ok(Header { nodes, symbols, columns_at, units_at }) } else { Err(LoadError::Truncated) }
}

fn check(is_sound: bool) -> Result<(), LoadError> {
    if is_sound { Ok(()) } else { Err(LoadError::Damaged) }
}

/// Reads the nodes and checks that there is a root, that children follow their parent and that every symbol exists.
fn read_nodes(bytes: &[u8], header: &Header) -> Result<Vec<Node>, LoadError> {
    let count = header.nodes;
    check(count > 0)?;
    let firsts = (0..=count).map(|node| u32_at(bytes, HEADER_BYTES + node * 4)).collect::<Option<Vec<u32>>>();
    let firsts = firsts.ok_or(LoadError::Truncated)?;
    let column = |index: usize| &bytes[header.columns_at + index * count..header.columns_at + (index + 1) * count];
    let (symbol, freq, best, form) = (column(0), column(1), column(2), column(3));
    check(firsts.windows(2).enumerate().all(|(node, pair)| pair[0] as usize > node && pair[0] <= pair[1]))?;
    check(firsts[count] as usize == count)?;
    check(symbol.iter().skip(1).all(|&id| usize::from(id) < header.symbols))?;
    let node = |i: usize| Node { first: firsts[i], symbol: symbol[i], freq: freq[i], best: best[i], form: form[i] };
    let end = Node { first: count as u32, symbol: 0, freq: 0, best: 0, form: 0 };
    Ok((0..count).map(node).chain([end]).collect())
}

impl Lexicon {
    /// Reads and checks a dictionary file; later lookups rely on these checks.
    pub fn open(bytes: &[u8]) -> Result<Self, LoadError> {
        let header = read_header(bytes)?;
        let nodes = read_nodes(bytes, &header)?;
        let units: Vec<u16> =
            bytes[header.units_at..].as_chunks::<2>().0.iter().map(|pair| u16::from_le_bytes(*pair)).collect();
        let (symbols, spellings) = units.split_at(header.symbols);
        let letters = symbols.iter().map(|unit| char::from_u32(u32::from(*unit))).collect::<Option<_>>();
        Ok(Self {
            nodes,
            symbols: letters.ok_or(LoadError::Damaged)?,
            spellings: read_spellings(spellings).ok_or(LoadError::Damaged)?,
        })
    }
}

impl Words for Lexicon {
    fn symbols(&self) -> &[char] {
        &self.symbols
    }

    #[inline]
    fn children(&self, node: usize) -> impl Iterator<Item = Child> {
        let start = self.nodes[node].first as usize;
        let end = self.nodes[node + 1].first as usize;
        let child = move |(i, node): (usize, &Node)| Child {
            node: start + i,
            symbol: u32::from(node.symbol),
            freq: node.freq,
            best: node.best,
        };
        self.nodes[start..end].iter().enumerate().map(child)
    }

    fn freq(&self, node: usize) -> u8 {
        self.nodes[node].freq
    }

    fn spell(&self, node: usize, key: &str) -> String {
        match self.nodes[node].form {
            1 => capitalize(key),
            2 => key.to_uppercase(),
            3 => self.spellings.get(&(node as u32)).cloned().unwrap_or_else(|| key.to_owned()),
            _ => key.to_owned(),
        }
    }
}
