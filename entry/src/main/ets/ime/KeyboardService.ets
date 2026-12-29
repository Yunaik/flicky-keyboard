import { inputMethodEngine, InputMethodExtensionAbility } from '@kit.IMEKit';
import { Configuration, ConfigurationConstant, EnvironmentCallback, Want } from '@kit.AbilityKit';
import { display } from '@kit.ArkUI';
import { BusinessError } from '@kit.BasicServicesKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { NAVIGATION_SPACE, Screen } from '../engine/settings';
import { isHalfFolded } from './codes';
import { runtime } from './Runtime';

function currentScreen(): Screen {
  const screen = display.getDefaultDisplaySync();
  const halfFolded = display.isFoldable() && isHalfFolded(display.getFoldStatus());
  return {
    width: screen.width / screen.densityPixels,
    height: screen.height / screen.densityPixels,
    halfFolded: halfFolded,
  };
}

function isDark(configuration: Configuration): boolean {
  return configuration.colorMode === ConfigurationConstant.ColorMode.COLOR_MODE_DARK;
}

export default class KeyboardService extends InputMethodExtensionAbility {
  private panel: inputMethodEngine.Panel | null = null;
  private keysHeight: number = 0;
  private environment: number = 0;
  private readonly onStop = (): void => runtime.stop();
  private readonly onHide = (): void => runtime.hidden();
  private readonly onScreenChange = (): void => {
    runtime.controller?.setScreen(currentScreen());
    // The panel is measured in pixels, which can change while the size in vp stays.
    this.resize();
  };

  onCreate(want: Want): void {
    runtime.load(this.context, currentScreen(), (height: number) => {
      this.keysHeight = height;
      this.resize();
    });
    runtime.controller?.setSystemDark(isDark(this.context.config));
    const watcher: EnvironmentCallback = {
      onConfigurationUpdated: (configuration: Configuration) => {
        runtime.controller?.setSystemDark(isDark(configuration));
      },
      onMemoryLevel: () => {},
    };
    this.environment = this.context.getApplicationContext().on('environment', watcher);
    const ability = inputMethodEngine.getInputMethodAbility();
    ability.on('inputStart', (keyboard: inputMethodEngine.KeyboardController, client: inputMethodEngine.InputClient) => {
      runtime.start(keyboard, client);
    });
    ability.on('inputStop', this.onStop);
    ability.on('keyboardHide', this.onHide);
    const delegate = inputMethodEngine.getKeyboardDelegate();
    delegate.on('selectionChange', (_oldBegin: number, _oldEnd: number, begin: number, end: number) => runtime.cursorMoved(begin, end));
    delegate.on('editorAttributeChanged', (attribute: inputMethodEngine.EditorAttribute) => runtime.fieldChanged(attribute));
    display.on('change', this.onScreenChange);
    if (display.isFoldable()) {
      display.on('foldStatusChange', this.onScreenChange);
    }
    this.openPanel().catch((error: BusinessError) => this.report('panel', error));
  }

  onDestroy(): void {
    this.context.getApplicationContext().off('environment', this.environment)
      .catch((error: BusinessError) => this.report('environment', error));
    display.off('change', this.onScreenChange);
    if (display.isFoldable()) {
      display.off('foldStatusChange', this.onScreenChange);
    }
    const ability = inputMethodEngine.getInputMethodAbility();
    ability.off('inputStart');
    ability.off('inputStop', this.onStop);
    ability.off('keyboardHide', this.onHide);
    const delegate = inputMethodEngine.getKeyboardDelegate();
    delegate.off('selectionChange');
    delegate.off('editorAttributeChanged');
    runtime.close();
    if (this.panel !== null) {
      inputMethodEngine.getInputMethodAbility().destroyPanel(this.panel)
        .catch((error: BusinessError) => this.report('panel', error));
    }
  }

  private async openPanel(): Promise<void> {
    const info: inputMethodEngine.PanelInfo = {
      type: inputMethodEngine.PanelType.SOFT_KEYBOARD,
      flag: inputMethodEngine.PanelFlag.FLG_FIXED,
    };
    this.panel = await inputMethodEngine.getInputMethodAbility().createPanel(this.context, info);
    this.resize();
    await this.panel.setUiContent('pages/Keyboard');
  }

  private resize(): void {
    const screen = display.getDefaultDisplaySync();
    // HarmonyOS refuses a panel over its limit, also by a part of a pixel.
    const height = Math.floor((this.keysHeight + NAVIGATION_SPACE) * screen.densityPixels);
    this.panel?.resize(screen.width, height).catch((error: BusinessError) => this.report('resize', error));
  }

  private report(action: string, error: BusinessError): void {
    hilog.error(0, 'Flicky', '%{public}s failed: %{public}d %{public}s', action, error.code, error.message);
  }
}
