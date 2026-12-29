/// A trie node as its parent lists it.
#[derive(Clone, Copy)]
pub struct Child {
    pub node: usize,
    pub symbol: u32,
    /// How common the word that ends here is, or 0.
    pub freq: u8,
    /// The highest frequency at or below the node.
    pub best: u8,
}

pub fn capitalize(key: &str) -> String {
    let mut letters = key.chars();
    letters.next().map_or(String::new(), |first| first.to_uppercase().chain(letters).collect())
}

/// Words in a trie whose root is node 0.
pub trait Words {
    fn symbols(&self) -> &[char];
    /// The children of a node, sorted by their letter.
    fn children(&self, node: usize) -> impl Iterator<Item = Child>;
    fn freq(&self, node: usize) -> u8;
    /// The normal spelling of the word that ends at a node.
    fn spell(&self, node: usize, key: &str) -> String;

    fn symbol_id(&self, letter: char) -> Option<u32> {
        self.symbols().iter().position(|symbol| *symbol == letter).map(|id| id as u32)
    }

    fn node_of(&self, key: &str) -> Option<usize> {
        key.chars().try_fold(0, |node, letter| {
            let symbol = self.symbol_id(letter)?;
            self.children(node).find(|child| child.symbol == symbol).map(|child| child.node)
        })
    }

    /// The normal spelling of a word, or None when the list does not contain it.
    fn lookup(&self, text: &str) -> Option<String> {
        let key = text.to_lowercase();
        let node = self.node_of(&key)?;
        (self.freq(node) > 0).then(|| self.spell(node, &key))
    }

    /// How common a word is, or 0 when the list does not contain it.
    fn frequency(&self, key: &str) -> u8 {
        self.node_of(key).map_or(0, |node| self.freq(node))
    }

    /// The frequency of the best word behind each symbol that can follow a prefix.
    fn next_symbols(&self, prefix: &str) -> Vec<(u32, u8)> {
        let node = self.node_of(&prefix.to_lowercase());
        let living = |child: &Child| child.best > 0;
        node.map_or(Vec::new(), |node| {
            self.children(node).filter(living).map(|child| (child.symbol, child.best)).collect()
        })
    }
}
