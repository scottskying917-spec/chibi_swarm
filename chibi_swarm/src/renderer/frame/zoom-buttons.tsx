import { tr } from '../../words/tr.ts';

/** An icon button of the row: its words are its name and its hint. */
function ZoomButton({ label, can, onPress, children }: { label: string; can: boolean; onPress(): void; children: React.ReactNode }) {
  return (
    <button type="button" className="btn btn-frame btn-icon" aria-label={label} title={label} disabled={!can} onClick={onPress}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        {children}
      </svg>
    </button>
  );
}

/** Nearer, farther, and all of it: the same three under the room and on the board. `whole`: there is nothing more to show; `all`: what 「all of it」 is called. */
export function ZoomButtons({ zoom, whole, all, onNearer, onFarther, onFit }: { zoom: { nearer: boolean; farther: boolean }; whole: boolean; all: string; onNearer(): void; onFarther(): void; onFit(): void }): React.JSX.Element {
  return (
    <>
      <ZoomButton label={tr`放大`} can={zoom.nearer} onPress={onNearer}>
        <path d="M12 6v12M6 12h12" />
      </ZoomButton>
      <ZoomButton label={tr`縮小`} can={zoom.farther} onPress={onFarther}>
        <path d="M6 12h12" />
      </ZoomButton>
      <ZoomButton label={all} can={!whole} onPress={onFit}>
        <path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15" />
        <rect x="9" y="9" width="6" height="6" rx="1" />
      </ZoomButton>
    </>
  );
}
