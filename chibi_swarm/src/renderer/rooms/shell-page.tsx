import { ROOM_COLOURS } from '../../domain/room-colours.ts';
import { ownColours } from '../../domain/room-shell.ts';
import type { StyledRoom } from '../../domain/own-room.ts';
import { ROOMS } from '../../domain/room.ts';
import { tr } from '../../words/tr.ts';

/** The page 「牆地」 of the panel: the colours of the walls and of the floor, and the size of the room. */
export type ShellPageProps = {
  room: StyledRoom;
  /** Without a name: the style's own. */
  onColour(of: 'wall' | 'floor', name: string | undefined): void;
  onSize(size: string | undefined): void;
};

type Choice = { readonly id: string | undefined; readonly name: string; readonly paint?: string };
/** What the style came with, the first of its colours and the middle one of the sizes. */
const OWN = tr`原本的`;
const SIZES: readonly Choice[] = [
  { id: 'small', name: tr`小` },
  { id: undefined, name: tr`原本` },
  { id: 'large', name: tr`大` },
];

/** Some choices one of which is taken. Tab comes to that one; the arrows go round them, taking as they go. */
function Choices({ label, className, all, taken, onTake, children }: { label: string; className: string; all: readonly Choice[]; taken: string | undefined; onTake(id: string | undefined): void; children(choice: Choice): React.ReactNode }): React.JSX.Element {
  return (
    <div
      className={className}
      role="radiogroup"
      aria-label={label}
      onKeyDown={(event) => {
        const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
        if (step === 0) return;
        event.preventDefault();
        const next = (all.findIndex(({ id }) => id === taken) + step + all.length) % all.length;
        onTake(all[next]!.id);
        (event.currentTarget.children[next] as HTMLElement).focus();
      }}
    >
      {all.map((choice) => (
        <button
          key={choice.id ?? ''}
          type="button"
          role="radio"
          aria-checked={choice.id === taken}
          tabIndex={choice.id === taken ? 0 : -1}
          {...(choice.paint !== undefined && { 'aria-label': choice.name, title: choice.name, style: { '--paint': choice.paint } as React.CSSProperties })}
          onClick={() => choice.id !== taken && onTake(choice.id)}
        >
          {children(choice)}
        </button>
      ))}
    </div>
  );
}

function Colours({ of, label, room: { style, room }, onColour }: { of: 'wall' | 'floor'; label: string } & Pick<ShellPageProps, 'room' | 'onColour'>): React.JSX.Element {
  const own = ownColours(ROOMS[style]!)[of];
  const all: Choice[] = [{ id: undefined, name: OWN, paint: typeof own === 'string' ? own : own[0] }, ...Object.entries(ROOM_COLOURS[of]).map(([id, colour]) => ({ id, ...colour }))];
  return (
    <section className="shell-part">
      <h3>
        {label}
        <span>{all.find(({ id }) => id === room[of])!.name}</span>
      </h3>
      <Choices className="shell-colours" label={label} all={all} taken={room[of]} onTake={(name) => onColour(of, name)}>
        {() => (
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M5.5 12.5l4.3 4.3L18.5 8" />
          </svg>
        )}
      </Choices>
    </section>
  );
}

export function ShellPage({ room, onColour, onSize }: ShellPageProps): React.JSX.Element {
  return (
    <>
      <Colours of="wall" label={tr`牆壁`} room={room} onColour={onColour} />
      <Colours of="floor" label={tr`地板`} room={room} onColour={onColour} />
      <section className="shell-part">
        <h3>{tr`房間大小`}</h3>
        <Choices className="shell-sizes" label={tr`房間大小`} all={SIZES} taken={room.room.size} onTake={onSize}>
          {({ name }) => name}
        </Choices>
      </section>
    </>
  );
}
