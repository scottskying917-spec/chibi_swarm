import { useEffect, useId, useRef, useState } from 'react';
import type { Dots } from '../../domain/cut-out.ts';
import { NOT_TAKEN, type NotTaken } from '../../domain/look-words.ts';
import { HAND_LEAST } from '../../domain/typing-hands.ts';
import { stillAt, useHalf, type HalfMade, type Point } from './half-made.ts';
import { openedFor, tryCut, written, type Without } from './take-in.ts';
import { tr } from '../../words/tr.ts';

/** More than anybody would press on one picture. */
const POINTS_MOST = 40;
/** How far a key moves the cross, in dots of the screen; and with Shift held. */
const [STEP, FAR] = [4, 24];
const WAYS: Readonly<Record<string, Point>> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** Where the cross is after a key, on a picture shown this large: never off it. Null: the key moves nothing. */
export function crossAfter(key: string, far: boolean, [x, y]: Point, { width, height }: { readonly width: number; readonly height: number }): Point | null {
  const way = WAYS[key];
  if (way === undefined) return null;
  const by = far ? FAR : STEP;
  const within = (at: number): number => Math.min(1, Math.max(0, at));
  return [within(x + (way[0] * by) / width), within(y + (way[1] * by) / height)];
}

/**
 * A picture just chosen, with the figure cut out of it, before it is put anywhere: the person sees what will be used,
 * can press on what is left of the background, and says yes. `children`: what else there is to say with it, such as a
 * name. `onUse` says whether it was saved.
 */
export function TrialView({ dots, half, does, wide, ready = true, onUse, onAnother, children }: { dots: Dots; half: HalfMade; does: string; /** How wide it is shown, where it is a hand and no figure with feet. */ wide?: number; /** What else is asked for with it is there. */ ready?: boolean; onUse(picture: Without): Promise<boolean>; onAnother(): void; children?: React.ReactNode }): React.JSX.Element {
  const [points, setPoints] = useHalf(half, 'points');
  const cutWith = (at: readonly Point[]) => tryCut(dots, at, undefined, wide === undefined ? undefined : HAND_LEAST);
  const [trial, setTrial] = useState(() => cutWith(points));
  const [state, setState] = useState<'rest' | 'saving' | 'unsaved'>('rest');
  const canvas = useRef<HTMLCanvasElement>(null);
  /** Where the keyboard would press; seen as long as the keyboard is there, and goes on from where the mouse pressed last. */
  const [cross, setCross] = useState<{ readonly at: Point; readonly seen: boolean }>({ at: [0.5, 0.5], seen: false });
  const how = useId();
  const again = (next: readonly Point[]): void => {
    const cut = cutWith(next);
    // Pressed on the figure itself, there may be nothing left: then that press is as if it had not been.
    if (typeof cut === 'string') return;
    setPoints(next);
    setTrial(cut);
  };
  const press = (at: Point): void => {
    if (points.length < POINTS_MOST) again([...points, at]);
  };
  useEffect(() => {
    if (typeof trial === 'string') return;
    const { data, width, height } = trial.dots;
    canvas.current!.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
  }, [trial]);
  if (typeof trial === 'string')
    return (
      <div className="look-trial">
        <p className="look-why" role="alert">
          {NOT_TAKEN[trial]}
        </p>
        <button type="button" className="btn btn-confirm" onClick={onAnother}>
          {tr`換一張`}
        </button>
      </div>
    );
  return (
    <div className="look-trial">
      <div
        className="look-trial-press"
        role="application"
        tabIndex={0}
        aria-label={tr`點掉剩下的背景`}
        aria-describedby={how}
        onFocus={(event) => setCross({ ...cross, seen: event.currentTarget.matches(':focus-visible') })}
        onBlur={() => setCross({ ...cross, seen: false })}
        onKeyDown={(event) => {
          if (event.ctrlKey || event.altKey || event.metaKey) return;
          const presses = event.key === 'Enter' || event.key === ' ';
          const next = presses ? cross.at : crossAfter(event.key, event.shiftKey, cross.at, event.currentTarget.getBoundingClientRect());
          if (next === null) return;
          event.preventDefault();
          setCross({ at: next, seen: true });
          if (presses && !event.repeat) press(next);
        }}
      >
        <canvas
          ref={canvas}
          className="look-trial-picture"
          width={dots.width}
          height={dots.height}
          role="img"
          aria-label={tr`去掉背景後的樣子`}
          onClick={(event) => {
            const its = event.currentTarget.getBoundingClientRect();
            const at: Point = [(event.clientX - its.left) / its.width, (event.clientY - its.top) / its.height];
            setCross({ at, seen: false });
            press(at);
          }}
        />
        {cross.seen && (
          <svg className="look-trial-cross" viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" style={{ left: `${cross.at[0] * 100}%`, top: `${cross.at[1] * 100}%` }}>
            <path d="M12 1v22M1 12h22" />
            <path d="M12 1v22M1 12h22" />
          </svg>
        )}
      </div>
      <p className="look-note">
        <span id={how}>{cross.seen ? tr`用方向鍵移動十字，按 Enter 點下去。` : tr`還有沒去乾淨的背景？在圖上點它一下。`}</span>
        <button type="button" className="look-link" disabled={points.length === 0} onClick={() => again(points.slice(0, -1))}>
          {tr`退一步`}
        </button>
      </p>
      {trial.cut.short && wide === undefined && <p className="look-note look-hint">{tr`腳好像被切掉了。用從頭到腳都有的全身圖，站在房間裡才好看。`}</p>}
      {children}
      <div className="look-row">
        <button
          type="button"
          className="btn btn-confirm"
          disabled={state === 'saving' || !ready}
          onClick={() => {
            setState('saving');
            void written(trial, wide === undefined ? undefined : wide / trial.cut.box.w)
              .then((picture) => picture !== null && onUse(picture))
              .catch(() => false)
              .then((done) => setState(done ? 'rest' : 'unsaved'));
          }}
        >
          {does}
        </button>
        <button type="button" className="btn btn-plain" onClick={onAnother}>
          {tr`換一張`}
        </button>
      </div>
      {state === 'unsaved' && (
        <p className="look-why" role="alert">
          {NOT_TAKEN.unsaved}
        </p>
      )}
    </div>
  );
}

/** Where a picture is chosen, by a press, or by dropping it there or pasting it. */
export function TakePicture({ label, says = tr`也可以拖進來，或按 Ctrl＋V 貼上。背景會自動去掉。`, half, onDots }: { label: string; says?: string; /** Where the person is with it. */ half: HalfMade; onDots(dots: Dots): void }): React.JSX.Element {
  const [why, setWhy] = useState<NotTaken | null>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const take = async (files: readonly File[]): Promise<void> => {
    const [file] = files;
    if (file === undefined || busy) return;
    setBusy(true);
    setWhy(null);
    const dots = await openedFor(stillAt(half), file);
    setBusy(false);
    // Gone back meanwhile: nobody is taken here again by it.
    if (dots === null) return;
    if (typeof dots === 'string') setWhy(dots);
    else onDots(dots);
  };
  const latest = useRef(take);
  latest.current = take;
  useEffect(() => {
    // Pasted wherever the keyboard is, but for a field, whose own it is.
    const paste = (event: ClipboardEvent): void => {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea') !== null) return;
      const files = [...(event.clipboardData?.files ?? [])];
      if (files.length === 0) return;
      event.preventDefault();
      void latest.current(files);
    };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, []);
  return (
    <div className="look-take">
      <button
        type="button"
        className="look-drop"
        data-over={over ? '' : undefined}
        disabled={busy}
        onClick={() => input.current!.click()}
        onDragOver={(event) => {
          if (!event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          event.stopPropagation();
          event.dataTransfer.dropEffect = 'copy';
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setOver(false);
          void take([...event.dataTransfer.files]);
        }}
      >
        <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
          <path d="M12 16V5M7.5 9.5 12 5l4.5 4.5M4.5 15v3.5a1.5 1.5 0 0 0 1.5 1.5h12a1.5 1.5 0 0 0 1.5-1.5V15" />
        </svg>
        <strong>{busy ? tr`處理中…` : label}</strong>
        <small>{says}</small>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          // The same file can be chosen again.
          event.target.value = '';
          void take(files);
        }}
      />
      {why !== null && (
        <p className="look-why" role="alert">
          {NOT_TAKEN[why]}
        </p>
      )}
    </div>
  );
}
