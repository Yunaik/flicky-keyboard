# How correction works

1. Each touch has a price for every letter: the farther the touch is from a key, the higher the price.
2. The search compares the touches with every word in the dictionary, also with letters missing, added or swapped, and
   with a missing space between two words. Common words get a lower price. The cheapest word wins.
3. Taps far from the middle of their keys count as loose typing. The search then lowers the price of distance and raises
   the price of missing and swapped letters.
4. A real word that was hit by accident, such as "fore" for "ford", is replaced when the touches fit the other word
   clearly better.
5. Words that often follow the previous word get a lower price. The app contains a table of word pairs for this, as
   hashes and frequencies.
6. Near the border between two keys, the letter that can continue the word gets the larger touch area. After a complete
   word the space bar gets it.
7. The keyboard learns how far a finger lands from the middle of the keys and moves later touches back. In a simulation of a
   finger that lands off-centre, this raises correct English words from 82.7% to 97.7%.

## Measured correction

`npm run bench:touch` types 400 Tatoeba sentences per language with a simulated finger. Scatter is the spread of the taps
in key sizes. **Nobody has measured the keyboard on a phone yet.** Only the languages in the table are measured.

| Words right | Scatter 0.15 | Scatter 0.25 | Scatter 0.35 |
| --- | --- | --- | --- |
| English, swipes | 100.0% | 98.8% | 94.1% |
| English, space bar | 100.0% | 97.2% | 85.1% |
| English, swipes, finger lands low and right | 100.0% | 98.7% | 93.3% |
| German, swipes | 99.4% | 97.8% | 91.9% |
| German, space bar | 99.3% | 95.9% | 83.4% |
| German, swipes, finger lands low and right | 99.3% | 97.5% | 90.9% |
| Dutch, swipes | 100.0% | 98.9% | 93.1% |
| Dutch, space bar | 99.8% | 96.5% | 85.2% |
| Dutch, swipes, finger lands low and right | 99.9% | 98.5% | 91.9% |
| French, swipes | 98.5% | 97.3% | 92.1% |
| French, space bar | 98.2% | 95.2% | 82.2% |
| French, swipes, finger lands low and right | 98.5% | 97.1% | 90.1% |
| Italian, swipes | 98.6% | 96.6% | 90.4% |
| Italian, space bar | 98.3% | 94.5% | 80.1% |
| Italian, swipes, finger lands low and right | 98.6% | 96.6% | 89.0% |
| Spanish, swipes | 97.7% | 97.0% | 90.8% |
| Spanish, space bar | 97.6% | 93.8% | 80.6% |
| Spanish, swipes, finger lands low and right | 97.7% | 96.4% | 89.5% |
| Portuguese, swipes | 97.9% | 96.8% | 91.2% |
| Portuguese, space bar | 97.9% | 94.7% | 81.2% |
| Portuguese, swipes, finger lands low and right | 97.9% | 96.5% | 89.9% |
| Turkish, swipes | 99.8% | 97.6% | 89.9% |
| Turkish, space bar | 99.5% | 95.8% | 82.0% |
| Turkish, swipes, finger lands low and right | 99.8% | 97.2% | 87.4% |
| Polish, swipes | 98.1% | 95.7% | 88.1% |
| Polish, space bar | 97.8% | 93.3% | 79.1% |
| Polish, swipes, finger lands low and right | 98.0% | 95.3% | 86.8% |
| Russian, swipes | 99.2% | 97.6% | 91.2% |
| Russian, space bar | 97.5% | 92.4% | 79.5% |
| Russian, swipes, finger lands low and right | 99.2% | 97.4% | 89.9% |

The sentences have 4 to 14 words, no digits and only words that the dictionary contains. Words with an apostrophe, ß
or œ are skipped. Letters without a key are typed without their accent, and the accent must come back. Most mistakes left
in French, Italian, Spanish and Portuguese are pairs such as "e" and "è", where both words exist. The row above the
symbols and held letters write the accent directly. The word pairs were not counted from these sentences. The numbers may be slightly
optimistic, because the weight of the pairs was chosen with sentences from the same held-back part.
