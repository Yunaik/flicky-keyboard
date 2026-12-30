<h1 align="center">Flicky Keyboard</h1>

<p align="center">An open source keyboard for Android, iPhone and HarmonyOS that corrects rough typing with a swipe.</p>

<p align="center"><img src="docs/banner.svg" width="100%" alt="Flicky Keyboard. Swipe to correct rough typing. The bar shows which swipe writes which word. Swipe left deletes a word, swipe right fixes the word."></p>

<p align="center">
  <a href="https://github.com/Yunaik/flicky-keyboard/actions/workflows/ci.yml"><img src="https://github.com/Yunaik/flicky-keyboard/actions/workflows/ci.yml/badge.svg" alt="Tests"></a>
  <img src="https://img.shields.io/badge/Android-10%2B-0F6E68" alt="Android 10 or newer">
  <img src="https://img.shields.io/badge/iOS-17%2B-0F6E68" alt="iOS 17 or newer">
  <img src="https://img.shields.io/badge/HarmonyOS-5.0%2B-0F6E68" alt="HarmonyOS 5.0 or newer">
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-Apache%202.0-555" alt="Apache License 2.0"></a>
</p>

Tap roughly where the letters are, then swipe right to write the word you meant. Correction runs on the phone, and nothing you
type is sent. This is an early version.

<p align="center">
  <img src="docs/functions/type.gif" width="230" alt="Rough taps, then a swipe to the right">
  <img src="docs/functions/delete-word.gif" width="230" alt="A swipe to the left deletes a word">
  <img src="docs/functions/themes.gif" width="230" alt="Choosing a theme">
</p>

[Quick start](#quick-start) · [Privacy](#privacy) · [What it does](#what-it-does) · [All functions with videos](docs/functions.md) · [Contribute](CONTRIBUTING.md)

## Quick start

Flicky is not in an app store yet.

### Android

You need Android 10 or newer and a 64-bit processor.

1. On the phone, open the [latest release](https://github.com/Yunaik/flicky-keyboard/releases/latest) and download the `.apk` file.
2. Open the file. If Android asks, allow your browser to install apps.
3. Open Flicky and follow its two steps: turn the keyboard on, then choose it.

You can also [build the app yourself](CONTRIBUTING.md#build-the-apps). The tests ran in emulators with Android 10 and 15. Nobody has tried it on a real phone yet. Please
[tell us](https://github.com/Yunaik/flicky-keyboard/issues/new/choose) how it works on yours.

### iPhone

You need iOS 17 or newer. A TestFlight link will be here when Apple has reviewed the first build. Until then, build the app on a
Mac with Xcode 16 or newer:

1. Open `ios/Flicky.xcodeproj` and choose your team under Signing & Capabilities for both targets. A free Apple account works,
   but the app then stops after 7 days until you install it again. If Xcode cannot register the app, change both bundle
   identifiers; the keyboard's must start with the app's.
2. Run `Flicky` on the iPhone.
3. In Flicky, tap Open settings, then Keyboards, and turn on Flicky.
4. In any app, hold the globe key and choose Flicky.

Allow Full Access is optional. iOS needs it for sound, vibration, cut, copy and paste, and to fetch the words of other languages.
Select all and the photo theme are not available on iPhone.

### HarmonyOS

You need HarmonyOS 5.0 or newer. Until the app is in AppGallery, you build it yourself, because HarmonyOS installs a test build
only on registered devices.

1. Open the folder in DevEco Studio, turn on automatic signing and run the app on your phone or tablet.
2. Enable Flicky Keyboard in the system settings for input methods.
3. Open the app and tap **Flicky** in the list of keyboards. Choose it as the default keyboard on the page that opens.

### In your browser

You need [Node 24](https://nodejs.org) and nothing else.

```sh
git clone https://github.com/Yunaik/flicky-keyboard.git
cd flicky-keyboard
npm run play
```

Open <http://localhost:4173>, tap a few letters roughly and swipe right on the keys. Hold `123` for the settings.

## Privacy

The keyboard sends nothing that you type. It uses the internet for one thing: when you choose or first use a language
whose word list is not in the app, it fetches that list once. The server then sees your internet address and which language
you chose. The keyboard needs full access for this, on HarmonyOS and on iPhone.

The language named English is in the app and fetches nothing. English (UK) and German fetch their lists, as most languages do. Korean, Thai, Lao, Khmer, Burmese,
Tibetan and Mongolian have no word list. They have keys without correction and fetch nothing.

These things stay in the app's storage on the phone:

| Stored | Remove it |
| --- | --- |
| The words in your dictionary | Hold `123`, Dictionary, tap the word; or tap the word in the top bar again while it is there |
| How often you kept a word that the keyboard did not know, as a number made from its letters, only while Learn words is on; at most 1,000 words. Someone with the stored file could test which words are in it | Hold `123`, turn off Learn words |
| Texts you inserted with the Paste button | Swipe up on `123`, swipe left on a text |
| Average distance and number of touches per key, without text | Hold `123`, turn off Learn my touch |
| Pairs of words that you wrote one after the other, as numbers made from their letters, only while Next words is on; at most 1,000. Someone with the stored file could test which pairs are in it | Hold `123`, turn off Next words |
| The phrases you pinned, with their text | Hold `123`, Your phrases, tap the phrase |
| How often you sent a sentence, with a number made from its letters, only while Pinned phrases is on; at most 1,000. Sentences with digits, an @ or a dot inside a word are left out. A field that the app empties in another way, such as with a clear button, counts as sent. In some Android apps and on web pages, going from a text to an empty field also counts, and the question whether to pin it can then show in that field. Someone with the stored file could test whether a sentence is in it | Hold `123`, turn off Pinned phrases |
| Counts for the statistics: totals, and words per day for the last 30 days, without text | Delete the app's data |
| The emoji you used last, at most 32 | Delete the app's data |
| Your shortcuts, with their text | With no text before the cursor: hold `123`, New shortcut, tap the key |
| Settings, such as the language you type in, and a copy of your background photo | Delete the app's data |
| Whether a swipe has corrected a word yet, so that the bar stops explaining it | Delete the app's data |
| On iPhone: the first and the last day you opened the app, the number of such days, and when and for which version it last asked for a rating | Delete the app |
| On Android: when the app last asked for a rating, and for which version | Delete the app's data |

Passwords, email and web addresses, numbers and every unknown kind of field are plain fields. There the keyboard corrects
nothing, shows no suggestions or pop-ups, and stores nothing.

On iPhone, fields that turn off correction or name their content, such as a user name, are plain fields too. iOS shows
its own keyboard for passwords. A field that asks for no capitals gets none at the start of a sentence. Cut, copy, paste, sound and vibration need Allow Full Access; everything else works without it. The iPhone
keyboard fetches words only after you allow full access.

## What it does

- **It adapts to your finger.** The keyboard learns where you land on each letter and moves the touch area there.
- **It reads the pattern of your taps.** It can find a word when most of its letters are wrong but the taps are near the right
  keys. It also adds missing spaces, apostrophes, accents and umlauts.
- **It uses the previous word.** The same taps give "wind" alone and "wine" after "red".
- **It can offer the next word.** This is an experiment and off at first: hold `123`, Next words. In sentences that the word pairs
  were not counted from, the right word is one of the three in 28% of cases in English and 21% in German.
- **It can keep your phrases.** This is an experiment too: hold `123`, Pinned phrases. Pinned phrases show above the keys in an
  empty field and when you begin to write one. After you sent the same sentence three times, the keyboard asks whether to pin it. A phrase
  has at least two words with a space between them.
- **It edits with swipes.** Right corrects, left deletes a word, and up or down changes the word. These gestures follow Fleksy.
  The bar above the keys shows the arrow of the swipe beside each word, and a pale shape fills behind the word while
  your finger moves to it. The bar keeps its words while a long swipe deletes, and changes once when the finger lifts.
- **It has 32 languages and variants.** Korean, Thai, Lao, Khmer, Burmese, Tibetan and Mongolian have keys without correction.
- **It fits foldables.** The keys split on a wide screen, and one-handed keys fit a large phone.

In a simulation with taps spread by a quarter of a key, 98.8% of English words came out right with swipes. Nobody has measured
this on a phone yet. [How correction works](docs/correction.md) has the method, all results and their limits.

The action button can be a ✦ key for your own AI agent. It is not connected yet, and the button is Enter until you choose another
action: hold `123`, Action button. [This guide](docs/connect-your-ai.md) shows how to connect an agent.

### Foldables and flip phones

| Maker | Foldables and tri-folds tested | Flip phones tested | App |
| --- | --- | --- | --- |
| Huawei | Mate X5, X6 and X7, Mate XT, Mate XT 2, Pura X Max | Pura X, Pocket 2 and nova Flip (open) | HarmonyOS 5.0 or newer |
| Apple | iPhone Duo | None | iOS 17 or newer |
| Samsung | Galaxy Z Fold7, Z Fold8, Z Fold8 Ultra, Z TriFold | Galaxy Z Flip7, Z Flip8 | Android 10 or newer |
| Google | Pixel 10 Pro Fold, Pixel 11 Pro Fold | None | Android 10 or newer |
| Motorola | Razr Fold | Razr Ultra 2026 | Android 10 or newer |
| Xiaomi | Xiaomi 18 Fold, Mix Fold 4 | Mix Flip, Mix Flip 2 (open) | Android 10 or newer |

"Tested" means that `npm test` simulates the screen. No result in this table comes from a real phone.
[The page about screens](docs/screens.md) says what the tests check.

## Contribute

Bug reports from real phones help most. [CONTRIBUTING.md](CONTRIBUTING.md) explains how to report a bug, change the code and
build the apps. Report security problems as [SECURITY.md](SECURITY.md) describes.

## Credits

- The gestures follow Fleksy. Flicky Keyboard is an independent project.
- The dictionaries come from the word lists of the Android keyboard (AOSP LatinIME). Its
  [build file](https://android.googlesource.com/platform/packages/inputmethods/LatinIME/+/refs/heads/main/Android.bp) puts the
  whole project under Apache 2.0.
- The Chinese words come from the Pinyin keyboard of Android (AOSP PinyinIME), under Apache 2.0. The Cangjie codes and the traditional
  characters come from the Unihan database, © Unicode, Inc., under the Unicode License in
  [`downloads/zh.LICENSE.txt`](downloads/zh.LICENSE.txt).
- The Japanese words come from [Mozc](https://github.com/google/mozc). [`downloads/ja.LICENSE.txt`](downloads/ja.LICENSE.txt) has the notices of
  Mozc, IPAdic and the Okinawa dictionary.
- The word pairs, and the words of the languages without an Android list, are counted from the sentences of [Tatoeba](https://tatoeba.org), which are under
  [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/). `tests/sentences` contains 4,000 of these sentences with
  their Tatoeba numbers.
- The emoji and their order come from the Unicode emoji test file, © Unicode, Inc., under the
  [Unicode License](https://www.unicode.org/license.txt).

## Licence

The code is under the [Apache License 2.0](LICENSE). The word lists, the word pairs, the Tatoeba sentences and the emoji
list come from other projects, and the terms under [Credits](#credits) apply to them. The apps show all notices under "Show the licences"
([`licences.txt`](entry/src/main/resources/rawfile/licences.txt)).
