import { spawn } from 'node:child_process';
import { win32 } from 'node:path';
import { valueOf } from './places.ts';

/**
 * Windows' own voice typing (「語音輸入」). It has no way in for programs but the keys a person would press for it, the
 * Windows key and H: these are pressed for them, and only while the app's own window is the one in front, as they go to
 * whichever is. What it hears it writes where the keyboard is. The app neither hears nor keeps any of it.
 */

/** How long that may take in all: the first time Windows makes ready what presses them. */
const LIMIT_MS = 15_000;

/**
 * Both keys down and up again go to Windows as one: nothing comes in between, and none of them stays down. Nothing is
 * pressed while the person holds a key that would make it something else, or with another window in front.
 */
const KEYS = `
using System;
using System.Runtime.InteropServices;
public static class ChibiSwarmKeys {
  [StructLayout(LayoutKind.Explicit, Size = 40)]
  public struct Input {
    [FieldOffset(0)] public uint type;
    [FieldOffset(8)] public ushort key;
    [FieldOffset(12)] public uint how;
  }
  [DllImport("user32.dll")] static extern uint SendInput(uint count, Input[] those, int size);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
  static Input Key(ushort key, uint how) {
    Input one = new Input();
    one.type = 1;
    one.key = key;
    one.how = how;
    return one;
  }
  public static int Press(long window) {
    if (IntPtr.Size != 8) return 5;
    foreach (int held in new int[] { 0x10, 0x11, 0x12, 0x5B, 0x5C, 0x48 }) if (GetAsyncKeyState(held) < 0) return 4;
    if (GetForegroundWindow().ToInt64() != window) return 3;
    uint done = SendInput(4, new Input[] { Key(0x5B, 1), Key(0x48, 0), Key(0x48, 2), Key(0x5B, 3) }, 40);
    if (done == 4) return 0;
    if (done > 0) SendInput(2, new Input[] { Key(0x48, 2), Key(0x5B, 3) }, 40);
    return 6;
  }
}`;

/** What is run: `window` is the one that has to be in front. It ends with 0 once they are pressed. */
export const pressKeys = (window: bigint): string => [`$ErrorActionPreference = 'Stop'`, `Add-Type -TypeDefinition '${KEYS}'`, `$done = [ChibiSwarmKeys]::Press(${BigInt.asIntN(64, window)})`, `exit $done`].join('\n');

let under: Promise<boolean> | null = null;
/** Presses them for this window (as Windows calls it). Whether they were pressed: what Windows makes of it, it shows by itself. Asked again meanwhile, it is the same press: a second one could switch it off. */
export function openVoiceTyping(env: Readonly<Record<string, string | undefined>>, window: Buffer): Promise<boolean> {
  if (process.platform !== 'win32' || window.length !== 8) return Promise.resolve(false);
  under ??= new Promise<boolean>((resolve) => {
    const child = spawn(win32.join(valueOf(env, 'SYSTEMROOT') || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command', pressKeys(window.readBigInt64LE())], { windowsHide: true, stdio: 'ignore', timeout: LIMIT_MS });
    child.once('error', () => resolve(false));
    child.once('close', (code) => resolve(code === 0));
  }).finally(() => (under = null));
  return under;
}
