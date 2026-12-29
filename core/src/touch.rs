use crate::words::Words;

pub const SUBSTITUTION: f32 = 1.0;
const ACCENT: f32 = 0.1;

/// The middle of a letter key; one unit is a key wide in x and a row high in y.
#[derive(Clone, Copy)]
pub struct KeyCenter {
    pub letter: char,
    pub x: f32,
    pub y: f32,
}

/// A typed letter and where the finger touched.
#[derive(Clone, Copy)]
pub struct Tap {
    pub letter: char,
    pub x: f32,
    pub y: f32,
}

/// Each letter with a key, and the ones that people type with it when they have none.
const ACCENTS: &[(char, &str)] = &[
    ('a', "äàâáåãąăảạắằẳẵặấầẩẫậ"),
    ('o', "öôóòõơỏọốồổỗộớờởỡợ"),
    ('u', "üûúùūưủũụứừửữự"),
    ('e', "éèêëęẻẽẹếềểễệ"),
    ('c', "çć"),
    ('g', "ğ"),
    ('s', "şś"),
    ('n', "ñń"),
    ('i', "íïîìıỉĩị"),
    ('y', "ýỳỷỹỵ"),
    ('l', "ł"),
    ('d', "đ"),
    ('z', "źż"),
    ('е', "ё"),
    ('ь', "ъ"),
    ('ا', "أإآ"),
    ('د', "ذ"),
    ('ي', "ئ"),
];

fn base_of(accented: char) -> Option<char> {
    ACCENTS.iter().find(|(_, accents)| accents.contains(accented)).map(|(base, _)| *base)
}

type Spot = (f32, f32);

/// The key data of one dictionary symbol. A split layout has some letters twice.
struct Target {
    letter: char,
    spots: Vec<Spot>,
    base: Option<(char, Vec<Spot>)>,
}

/// Costs of reading a tap as each dictionary symbol.
pub struct TouchModel {
    keys: Vec<KeyCenter>,
    targets: Vec<Target>,
}

fn spots_of(keys: &[KeyCenter], letter: char) -> Vec<Spot> {
    keys.iter().filter(|key| key.letter == letter).map(|key| (key.x, key.y)).collect()
}

fn distance_cost(spots: impl IntoIterator<Item = Spot>, tap: &Tap, weight: f32) -> f32 {
    spots.into_iter().map(|(x, y)| weight * ((x - tap.x).powi(2) + (y - tap.y).powi(2))).fold(SUBSTITUTION, f32::min)
}

impl TouchModel {
    pub fn new(keys: Vec<KeyCenter>, lexicon: &impl Words) -> Self {
        let targets = lexicon.symbols().iter().map(|&letter| Target {
            letter,
            spots: spots_of(&keys, letter),
            base: base_of(letter).map(|base| (base, spots_of(&keys, base))),
        });
        Self { targets: targets.collect(), keys }
    }

    /// The mean squared distance between taps and the middle of their keys, in key sizes: 0 for perfect aim and about
    /// 0.17 when taps land anywhere on their keys.
    pub fn looseness(&self, taps: &[Tap]) -> f32 {
        let gap = |tap: &Tap| {
            let own = self.keys.iter().filter(|key| key.letter == tap.letter);
            let gaps = own.map(|key| (key.x - tap.x).powi(2) + (key.y - tap.y).powi(2));
            gaps.fold(f32::INFINITY, f32::min)
        };
        let known: Vec<f32> = taps.iter().map(gap).filter(|gap| gap.is_finite()).collect();
        known.iter().sum::<f32>() / known.len().max(1) as f32
    }

    /// Writes one cost per symbol; distance is the price of a squared key width between a tap and a key.
    pub fn costs(&self, tap: &Tap, distance: f32, costs: &mut Vec<f32>) {
        let own = spots_of(&self.keys, tap.letter);
        let typed = if own.is_empty() { 0.0 } else { distance_cost(own, tap, distance) };
        let beyond = |spots: &[Spot]| (distance_cost(spots.iter().copied(), tap, distance) - typed).max(0.0);
        costs.extend(self.targets.iter().map(|target| {
            if target.letter == tap.letter {
                return 0.0;
            }
            let direct = beyond(&target.spots).min(SUBSTITUTION);
            // Without a key for the accent, the plain letter does not say that the plain word was meant.
            let accent = if target.spots.is_empty() { 0.0 } else { ACCENT };
            target.base.as_ref().map_or(direct, |(base, spots)| {
                direct.min(accent + if *base == tap.letter { 0.0 } else { beyond(spots) })
            })
        }));
    }

    /// A tap in the middle of the letter's key, for text whose touches are unknown.
    pub fn centered(&self, letter: char) -> Tap {
        let key = self.keys.iter().find(|key| key.letter == letter);
        key.map_or(Tap { letter, x: -9.0, y: -9.0 }, |key| Tap { letter, x: key.x, y: key.y })
    }
}
