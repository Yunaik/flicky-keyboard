import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Writes the key sounds: short falling tones that fade out. */
const FOLDER = join(import.meta.dirname, '../entry/src/main/resources/rawfile');
const RATE = 22_050;
const SECONDS = 0.04;
const FADE = 180;
const LOUDNESS = 0.5;
const TONES: Record<string, number> = { letter: 1700, delete: 1150, other: 1400 };

function samplesOf(tone: number): Int16Array {
  return Int16Array.from({ length: Math.round(RATE * SECONDS) }, (_, i) => {
    const time = i / RATE;
    const pitch = tone * (1 - 4 * time);
    return 32_767 * LOUDNESS * Math.exp(-FADE * time) * Math.sin(2 * Math.PI * pitch * time);
  });
}

function wave(samples: Int16Array): Buffer {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + samples.byteLength, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  // One channel of whole numbers with 16 bits.
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(2 * RATE, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(samples.byteLength, 40);
  return Buffer.concat([head, Buffer.from(samples.buffer)]);
}

for (const [name, tone] of Object.entries(TONES)) writeFileSync(join(FOLDER, `${name}.wav`), wave(samplesOf(tone)));
