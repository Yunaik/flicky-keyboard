import { audio } from '@kit.AudioKit';
import { common } from '@kit.AbilityKit';
import { BusinessError } from '@kit.BasicServicesKit';
import { media } from '@kit.MediaKit';
import { hilog } from '@kit.PerformanceAnalysisKit';
import { vibrator } from '@kit.SensorServiceKit';
import { Click, Strength } from '../engine/controller';

const SOUNDS: Click[] = ['letter', 'delete', 'other'];
/** Fast typing can start a sound before the last one ends. */
const SOUNDS_AT_ONCE = 4;

function millisecondsOf(strength: Strength): number {
  switch (strength) {
    case 'light':
      return 8;
    case 'medium':
      return 16;
    default:
      return 28;
  }
}

/** The vibration and the sound of the keys. A failure is logged once and never stops the typing. */
export class KeyFeel {
  private pool: media.SoundPool | null = null;
  private readonly sounds: Map<Click, number> = new Map();
  private hasFailed: boolean = false;

  load(context: common.Context): void {
    this.open(context).catch((error: BusinessError) => this.failed('sound', error));
  }

  vibrate(strength: Strength): void {
    this.startVibration(millisecondsOf(strength)).catch((error: BusinessError) => this.failed('vibration', error));
  }

  click(sound: Click): void {
    this.play(sound).catch((error: BusinessError) => this.failed('sound', error));
  }

  close(): void {
    this.sounds.clear();
    this.pool?.release().catch((error: BusinessError) => this.failed('sound', error));
    this.pool = null;
  }

  /** Async, because the system throws at once without the permission. */
  private async startVibration(milliseconds: number): Promise<void> {
    const effect: vibrator.VibrateTime = { type: 'time', duration: milliseconds };
    const attribute: vibrator.VibrateAttribute = { usage: 'touch' };
    await vibrator.startVibration(effect, attribute);
  }

  private async play(sound: Click): Promise<void> {
    const id = this.sounds.get(sound);
    if (id !== undefined) {
      await this.pool?.play(id);
    }
  }

  private async open(context: common.Context): Promise<void> {
    // Mixes with music that plays, where other kinds of sound would pause it.
    const renderer: audio.AudioRendererInfo = { usage: audio.StreamUsage.STREAM_USAGE_MUSIC, rendererFlags: 1 };
    const pool = await media.createSoundPool(SOUNDS_AT_ONCE, renderer);
    this.pool = pool;
    for (const sound of SOUNDS) {
      const file = context.resourceManager.getRawFdSync(`${sound}.wav`);
      this.sounds.set(sound, await pool.load(file.fd, file.offset, file.length));
    }
  }

  private failed(what: string, error: BusinessError): void {
    if (!this.hasFailed) {
      this.hasFailed = true;
      hilog.error(0, 'Flicky', '%{public}s failed: %{public}d %{public}s', what, error.code, error.message);
    }
  }
}
