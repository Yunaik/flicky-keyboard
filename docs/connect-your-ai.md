# Connect your own AI

The ✦ button is reserved for an agent, and holding the space bar is reserved for voice. **Neither is connected yet:**
today both show a short notice, and the space bar does not mention voice. The action button is Enter at first. To make it the ✦ button, hold `123`, open
Keys and choose Agent under Action button. It is at the bottom right, or in the top bar when the bottom row is off. The keyboard contains no model and
prefers no provider.

```mermaid
flowchart LR
  key["✦ button"] --> host["Host.askAgent<br>(you add this)"]
  host --> agent["Your agent<br>on the phone or a server"]
  agent --> insert["controller.pasted<br>writes the answer"]
```

To connect an agent:

1. In [`controller.ts`](../entry/src/main/ets/engine/controller.ts), add `askAgent(): void` to the `Host` interface and
   call it from the `agent` entry of `actions`:

   ```ts
   agent: () => {
     if (this.session.isPrivate()) this.notice = 'The agent is off in this field';
     else this.host.askAgent();
   },
   ```

2. Implement `askAgent` in [`HarmonyHost.ets`](../entry/src/main/ets/ime/HarmonyHost.ets) for the phone and in
   [`playground/app.ts`](../playground/app.ts) for the browser. On the phone, `readBefore` gives you up to 256 characters
   before the cursor. It never answers in Android apps, whose text the keyboard cannot read. Pass `HarmonyHost` a callback in
   [`Runtime.ets`](../entry/src/main/ets/ime/Runtime.ets), as `pickPhoto` does.

   The iPhone and Android apps share [`bridge/bridge.ts`](../bridge/bridge.ts). Add `askAgent` to its `Phone` interface and to its
   `host`. For step 3, add `say` to its `Keyboard` interface, to `Brain.swift` and to `Brain.kt`, as `tell` is there. `switchKeyboard` shows the way through the other files:

   - iPhone: [`Brain.swift`](../ios/Core/Brain.swift), [`KeyboardViewController.swift`](../ios/Keyboard/KeyboardViewController.swift) and
     the test phone in `ios/Tests/BrainTests.swift`.
   - Android: [`bridge/android.ts`](../bridge/android.ts), [`Brain.kt`](../android/app/src/main/java/app/flicky/keyboard/Brain.kt),
     [`KeyboardService.kt`](../android/app/src/main/java/app/flicky/keyboard/KeyboardService.kt) and the test phone in `BrainTest.kt`.

   Then run `npm run ios` and `npm run android`, which build the scripts inside the apps.
3. Show progress with `controller.say('Thinking')` and write the answer with `controller.pasted(answer, false)`. `false`
   keeps the answer out of the list of pasted texts. Then call `controller.say('')`, also after an error, to show the
   suggestions again. Drop the answer if the user has moved to another field.

   In the iPhone and Android apps, the second value of `pasted` means the opposite: `true` marks a secret text, which is not kept. On
   Android, call `brain.pasted(answer, true)`. On iPhone, first give `pasted` in `Brain.swift` a second value `isSecret` and send it
   along, because today it sends only the text, and the keyboard would keep the answer.
4. Add `askAgent` to the test hosts in `tests/controller.test.ts`, `tests/devices.test.ts`, `tests/functions.test.ts`,
   `tests/ios.test.ts` and `tests/typist.ts`, and to the host in `guide/recorder.ts`. Change the `agent` demo and the test that expect the placeholder notice. To make
   the agent the first action of new installs, change `action` in `defaultSettings` of [`settings.ts`](../entry/src/main/ets/engine/settings.ts).

An agent on a server also needs the permission `ohos.permission.INTERNET` in
[`module.json5`](../entry/src/main/module.json5), which the app uses to fetch words. HarmonyOS also restricts the network
for a keyboard in basic access mode. Check for `SecurityMode.FULL` with `getSecurityMode()` before you send anything. Tell
your users which text leaves the phone, and send it only after they press the key.
