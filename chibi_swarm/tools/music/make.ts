/** Makes the background music anew: `node tools/music/make.ts [id ...]`. Needs ffmpeg; what it makes is kept in src/renderer/music. */
import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RATE } from './instruments.ts';
import { clashes } from './score.ts';
import { PIECES, played } from './tunes.ts';

const to = join(import.meta.dirname, '../../src/renderer/music');
mkdirSync(to, { recursive: true });
const wanted = process.argv.slice(2);
for (const piece of PIECES) {
  if (wanted.length > 0 && !wanted.includes(piece.id)) continue;
  const { left, right, chords, tune } = played(piece);
  for (const line of clashes(tune, chords)) console.log(`${piece.id}: ${line}`);
  const both = new Float32Array(left.length * 2);
  let top = 0;
  for (let i = 0; i < left.length; i++) {
    // A player that goes back to the beginning is silent for a hundredth of a second (measured 2026-12-26: 7 to 11 ms): just before the beat it goes out and comes in.
    const edge = Math.min(1, i / 144, (left.length - 1 - i) / 336);
    both[2 * i] = left[i]! * edge;
    both[2 * i + 1] = right[i]! * edge;
    top = Math.max(top, Math.abs(left[i]!), Math.abs(right[i]!));
  }
  const raw = join(to, `${piece.id}.f32`);
  writeFileSync(raw, Buffer.from(both.buffer));
  const out = join(to, `${piece.id}.ogg`);
  // All of them equally loud, and quieter than what the app says itself.
  const read = ['-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', raw];
  const heard = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...read, '-af', 'loudnorm=I=-20:TP=-2:LRA=9:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' });
  const loud = Number(/"input_i"\s*:\s*"([-\d.]+)"/.exec(heard.stderr)?.[1]);
  if (!Number.isFinite(loud)) throw new Error(`${piece.id}: ffmpeg says nothing of its loudness\n${heard.stderr}`);
  const more = Math.min(-20 - loud, -1.5 - 20 * Math.log10(top));
  const made = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...read, '-af', `volume=${more.toFixed(2)}dB`, '-c:a', 'libopus', '-b:a', '72k', '-map_metadata', '-1', out], { encoding: 'utf8' });
  rmSync(raw);
  if (made.status !== 0) throw new Error(made.stderr);
  console.log(`${piece.id}: ${(left.length / RATE).toFixed(1)} s, ${Math.round(statSync(out).size / 1000)} KB, was ${loud} LUFS with a top of ${top.toFixed(2)}, ${more.toFixed(1)} dB more`);
}
