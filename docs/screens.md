# Foldables and flip phones

The layout follows the size of the screen. A screen at least 600 units wide, such as most open foldables, splits the keys
for two thumbs. A narrower screen, such as a cover screen or an open flip phone held upright, gets one block. A short
screen gets lower rows.

| Maker | Foldables and tri-folds tested | Flip phones tested | App |
| --- | --- | --- | --- |
| Huawei | Mate X5, X6 and X7, Mate XT, Mate XT 2, Pura X Max | Pura X, Pocket 2 and nova Flip (open) | HarmonyOS 5.0 or newer |
| Apple | iPhone Duo | None | iOS 17 or newer |
| Samsung | Galaxy Z Fold7, Z Fold8, Z Fold8 Ultra, Z TriFold | Galaxy Z Flip7, Z Flip8 | Android 10 or newer |
| Google | Pixel 10 Pro Fold, Pixel 11 Pro Fold | None | Android 10 or newer |
| Motorola | Razr Fold | Razr Ultra 2026 | Android 10 or newer |
| Xiaomi | Xiaomi 18 Fold, Mix Fold 4 | Mix Flip, Mix Flip 2 (open) | Android 10 or newer |

"Tested" means that `npm test` simulates the screen. **No result in this table comes from a real phone.** For each screen in
[`tests/devices.ts`](../tests/devices.ts), upright and on its side and at five pixel densities, the tests check that:

- a tap on the middle of every letter key writes that letter,
- the keyboard takes at most 70% of the screen height,
- each key is at least 25 units wide and each row at least 28 units high.

The tests repeat this for aspect ratios from 1:1 to 1:2.5 in steps of 0.1, at seven widths. Other phones, such as the
Mate 80 Pro, Pura 80 and iPhone 18 Pro, are in the same list. The phone's system decides whether a keyboard may open on a
cover screen. On iPhone the keyboard does not detect a half-folded screen.
