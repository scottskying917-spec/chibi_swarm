import type { Settings } from '../contracts/app-api.ts';
import { lastsOf, tuneOf, type RingName } from '../domain/sounds.ts';
import { music } from './music.ts';

/** Plays the app's tunes. In an isolated run nothing is heard: what would have been is written down for the test to read. */
declare global {
  interface Window {
    __chibiRings?: { ring: RingName; set: string; volume: number }[];
  }
}

const isolated = new URLSearchParams(location.search).has('isolated');
/** A second call of the same kind within this long is the same news: it is heard once. */
const APART_MS = 1200;

let context: AudioContext | null = null;
let playing = 0;
const buffers = new Map<string, AudioBuffer>();
let last: { ring: RingName; at: number } | null = null;

function play(ring: RingName, { soundSet, volume }: Pick<Settings, 'soundSet' | 'volume'>): void {
  // The background music falls silent first, and comes back a few seconds after.
  const quietIn = music.makeWay(lastsOf(soundSet, ring) * 1000);
  if (isolated) return void (window.__chibiRings ??= []).push({ ring, set: soundSet, volume });
  context ??= new AudioContext();
  const on = context;
  const key = `${soundSet} ${ring}`;
  let buffer = buffers.get(key);
  if (buffer === undefined) {
    const { left, right } = tuneOf(soundSet, ring, on.sampleRate);
    buffer = on.createBuffer(2, left.length, on.sampleRate);
    buffer.getChannelData(0).set(left);
    buffer.getChannelData(1).set(right);
    buffers.set(key, buffer);
  }
  const [source, gain] = [on.createBufferSource(), on.createGain()];
  source.buffer = buffer;
  // The ear takes loudness by proportion: half way along the slider is to sound half as loud.
  gain.gain.value = volume ** 2;
  source.connect(gain).connect(on.destination);
  playing += 1;
  source.onended = () => {
    playing -= 1;
    // Nothing to play: the sound card is let go of.
    if (playing === 0) void on.suspend();
  };
  void on.resume().then(() => source.start(on.currentTime + quietIn / 1000));
}

/** For the person: a decision waits, or a project is done. */
export function ringFor(ring: RingName, settings: Settings): void {
  if (!settings.sound || settings.volume === 0) return;
  const now = performance.now();
  if (last !== null && last.ring === ring && now - last.at < APART_MS) return;
  last = { ring, at: now };
  play(ring, settings);
}

/** To try one out in the settings: always heard. */
export const hearRing = (ring: RingName, settings: Settings): void => play(ring, settings);
