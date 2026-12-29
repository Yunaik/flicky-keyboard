import type { Click, Strength } from '../entry/src/main/ets/engine/controller';

const MILLISECONDS: Record<Strength, number> = { light: 8, medium: 16, strong: 28 };

/** Phones vibrate; computers and Safari ignore it. */
export function vibrate(strength: Strength): void {
  navigator.vibrate?.(MILLISECONDS[strength]);
}

let audio: AudioContext | undefined;
const sounds = new Map<Click, Promise<AudioBuffer>>();

async function load(audioContext: AudioContext, sound: Click): Promise<AudioBuffer> {
  return audioContext.decodeAudioData(await (await fetch(`/${sound}.wav`)).arrayBuffer());
}

/** A browser allows sound only after the first touch. */
export async function click(sound: Click): Promise<void> {
  audio ??= new AudioContext({ latencyHint: 'interactive' });
  const loading = sounds.get(sound) ?? load(audio, sound);
  sounds.set(sound, loading);
  const player = new AudioBufferSourceNode(audio, { buffer: await loading });
  player.connect(audio.destination);
  player.start();
}
