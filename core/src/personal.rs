use crate::words::{Child, Words};

/// How common the user's words are, on the scale of the dictionary.
const FREQ: u8 = 170;

#[derive(Default)]
struct Node {
    symbol: u32,
    best: u8,
    /// Sorted by letter.
    children: Vec<usize>,
    /// The ways the user writes the word that ends here; the oldest one counts.
    spellings: Vec<String>,
}

/// The user's own words. Learning or forgetting one takes time for its letters only.
// ponytail: nodes of forgotten words stay until the language opens again; reuse them if people forget thousands.
pub struct Personal {
    nodes: Vec<Node>,
    symbols: Vec<char>,
}

impl Default for Personal {
    fn default() -> Self {
        Self { nodes: vec![Node::default()], symbols: Vec::new() }
    }
}

impl Personal {
    /// Adds a word under its small letters.
    pub fn learn(&mut self, key: &str, word: &str) {
        let mut path = vec![0];
        for letter in key.chars() {
            path.push(self.child_for(path[path.len() - 1], letter));
        }
        let spellings = &mut self.nodes[path[path.len() - 1]].spellings;
        if !spellings.iter().any(|known| known == word) {
            spellings.push(word.to_owned());
        }
        self.update_best(&path);
    }

    pub fn forget(&mut self, key: &str, word: &str) {
        let ends = key.char_indices().map(|(at, _)| at).chain([key.len()]);
        let path: Option<Vec<usize>> = ends.map(|end| self.node_of(&key[..end])).collect();
        let Some(path) = path else { return };
        self.nodes[path[path.len() - 1]].spellings.retain(|known| known != word);
        self.update_best(&path);
    }

    fn child_for(&mut self, node: usize, letter: char) -> usize {
        let symbol = self.symbol_for(letter);
        let letter_of = |child: &usize| self.symbols[self.nodes[*child].symbol as usize];
        match self.nodes[node].children.binary_search_by_key(&letter, letter_of) {
            Ok(at) => self.nodes[node].children[at],
            Err(at) => {
                let made = self.nodes.len();
                self.nodes.push(Node { symbol, ..Node::default() });
                self.nodes[node].children.insert(at, made);
                made
            }
        }
    }

    fn symbol_for(&mut self, letter: char) -> u32 {
        self.symbol_id(letter).unwrap_or_else(|| {
            self.symbols.push(letter);
            self.symbols.len() as u32 - 1
        })
    }

    fn update_best(&mut self, path: &[usize]) {
        for &node in path.iter().rev() {
            let below = self.nodes[node].children.iter().map(|&child| self.nodes[child].best).max();
            self.nodes[node].best = self.freq(node).max(below.unwrap_or(0));
        }
    }
}

impl Words for Personal {
    fn symbols(&self) -> &[char] {
        &self.symbols
    }

    fn children(&self, node: usize) -> impl Iterator<Item = Child> {
        self.nodes[node].children.iter().map(|&child| {
            let Node { symbol, best, .. } = self.nodes[child];
            Child { node: child, symbol, freq: self.freq(child), best }
        })
    }

    fn freq(&self, node: usize) -> u8 {
        if self.nodes[node].spellings.is_empty() { 0 } else { FREQ }
    }

    fn spell(&self, node: usize, key: &str) -> String {
        self.nodes[node].spellings.first().map_or_else(|| key.to_owned(), Clone::clone)
    }
}
