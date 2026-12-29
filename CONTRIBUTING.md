# Contributing

## Report a bug

Bug reports from real phones help most, above all from foldables and flip phones. Use the
[bug form](https://github.com/Yunaik/flicky-keyboard/issues/new/choose) and name the model, the language, what you typed and
what you expected. Leave passwords and private messages out of issues and recordings. Report a security problem as
[SECURITY.md](SECURITY.md) describes.

## Change the code

1. Install [Node 24](https://nodejs.org). `npm test` needs no packages. A change in `core` also needs
   [Rust](https://rustup.rs).
2. Write a test that fails, then the change. A new function also needs a demo in `demos/functions.ts` and a video.
3. If you changed `engine` or `bridge`, run `npm run ios`, `npm run android` and `npm run guide`. If you changed `core`, build
   the native libraries again with the scripts below.
4. Run `npm test` and open a pull request with one change in it. CI runs the tests and builds the Android and iPhone apps.

To test another screen, add its size in pixels to [`tests/devices.ts`](tests/devices.ts). Your contribution is under the
[Apache License 2.0](LICENSE), as section 5 of the licence says.

## Build the apps

You need no Rust for the apps, because the built engine is in `native`. The [README](README.md#quick-start) has the steps for iPhone
and HarmonyOS.

For Android you need JDK 17 and the Android SDK with platform 36, NDK 27.1.12297006 and CMake 3.22 or later. The first build
downloads [QuickJS](https://github.com/quickjs-ng/quickjs), which runs the TypeScript engine. Set `ANDROID_HOME` to the folder of
the SDK, connect a phone with USB debugging, and run:

```sh
(cd android && ./gradlew installDebug)
```

The Android tests ran in emulators with Android 10 and 15, on Android 15 also at the screen sizes of small and large phones, a
foldable, a flip cover and a tablet.

## Folders

| Folder | Contents |
| --- | --- |
| `core` | Everything whose cost grows with the number of words, in Rust: dictionaries, the user's words, word pairs, Chinese and Japanese characters, and the correction search. `core/ffi` has the C interface |
| `entry/src/main/ets/engine` | Gestures, layouts, editing, settings and themes in TypeScript, without HarmonyOS APIs |
| `entry/src/main/ets/{app,ime,pages}`, `entry/src/main/cpp` | The HarmonyOS app and the bridge to the Rust library |
| `bridge` | What the iPhone and Android apps share: it connects `engine` to the app; only text, numbers and files pass between them |
| `ios` | The iPhone app: JavaScriptCore runs `engine` through `bridge`, and UIKit draws the board |
| `android` | The Android app: QuickJS runs `engine` through `bridge`, and Kotlin draws the board |
| `playground` | The same keyboard in a browser |
| `guide` | The texts of the app and the script of its tour; `npm run guide` records it with the real keyboard |
| `demos` | The steps that show and test each function; `scripts/record.ts` records the videos |

## Commands

```sh
npm test                    # Node 24
npm run test:browser        # the playground in Chrome; CHROME sets the path of the program
npm run bench               # correction quality and speed
npm run bench:touch         # correction for simulated fingers
npm run functions           # the function tables, after a change in demos
npm run licences            # the licences that the apps show, after a change in one of them
npm run guide               # the tour of the apps, after a change in engine or guide
npm run sounds              # the key sounds
(cd core && cargo test --workspace)
sh scripts/build-native.sh  # after a change in core

npm run ios                     # after a change in engine or bridge
sh scripts/test-ios.sh          # the Swift code without UIKit, on a Mac with Rust
sh scripts/build-ios-native.sh  # after a change in core
sh scripts/test-ios-phone.sh    # the iPhone keyboard in a new simulator, which the script deletes at the end

sh scripts/test-harmonyos.sh    # the HarmonyOS app on a running emulator, with DevEco Studio; deletes the settings of Flicky there

npm run android                                 # after a change in engine or bridge
(cd android && ./gradlew connectedAndroidTest)  # real touches on a phone or an emulator
sh scripts/build-android-native.sh              # after a change in core, with the Rust targets for Android
```

## Build the dictionaries and word pairs again

For the dictionaries, put the `<language>_wordlist.combined.gz` files of AOSP LatinIME into `wordlists` and run
`npm run dictionaries -- tr`, or without a language for all of them. The languages are `en`, `de`, `nl`, `fr`, `it`, `es`, `pt`,
`pt_PT`, `en_GB`, `pl`, `ru` and `tr`. The list of `pt` is `pt_BR_wordlist.combined.gz`. When a list is missing, no dictionary changes. The words of `id`, `ms`, `fil`, `vi`, `kk`, `ar` and `ug` are counted from Tatoeba's sentence files.

For the word pairs, put Tatoeba's `<language>_sentences.tsv.bz2` files into `wordlists` and run `npm run pairs -- en`, and
the same for the other languages. A new language needs these files, a line in
[`languages.ts`](entry/src/main/ets/engine/languages.ts) and one in `FILES` of `scripts/build-pairs.ts`.

For Chinese, put `rawdict_utf16_65105_freq.txt` of the AOSP Pinyin keyboard and `unihan/Unihan.zip` of unicode.org into `wordlists`. For
Japanese, put the `dictionary0*.txt` files of Mozc into `wordlists/mozc`. Then run `npm run characters -- zh`, and the same for `zh_Bopo`,
`zh_Cang` and `ja`.

The app contains the words of English. The other files are in `downloads`. Phones fetch them from this repository
at the tag in [`downloads.ts`](entry/src/main/ets/engine/downloads.ts). The repository must be public for this. After a change in
`downloads`, run `npm run words`, raise the number of the tag in `downloads.ts`, and push that tag with the commit. Keep the old tags, because
installed apps still use them.

For the emoji, put `emoji-test.txt` from [unicode.org](https://unicode.org/Public/emoji/15.1/emoji-test.txt) into
`wordlists` and run `npm run emoji`.

## Release

Raise the version first: `versionCode` and `versionName` in `android/app/build.gradle.kts`, `MARKETING_VERSION` in the Xcode
project, and `versionCode` and `versionName` in `AppScope/app.json5`.

### Android

Create the signing key once, outside the repository, and keep a backup. Android installs an update only if it has the same key.

```sh
keytool -genkeypair -keystore ~/flicky-release.jks -alias flicky -keyalg RSA -keysize 4096 -validity 10000
```

In the settings of the GitHub repository, create an environment named `release`. Under deployment branches and tags, allow only
tags that match `v*`; otherwise any workflow on any branch can read the key. Add four secrets to the environment:
`FLICKY_KEYSTORE_BASE64` (the output of `base64 -i ~/flicky-release.jks`), `FLICKY_KEYSTORE_PASSWORD`,
`FLICKY_KEY_ALIAS` and `FLICKY_KEY_PASSWORD`. Then push a tag such as `v0.1.0`. The
[release workflow](.github/workflows/release.yml) builds the engine from source, signs the APK and writes a draft release
with a checksum. Try the APK on a phone before you publish the draft.

### iPhone

You need a paid Apple Developer account, Xcode signed in to it, and an app in App Store Connect with the bundle identifier
`app.flicky.keyboard`. The build number must rise with every upload.

```sh
sh scripts/release-ios.sh TEAMID 1
```

In App Store Connect, add the build to a group of external testers and turn on its public link. Apple reviews the first build.
