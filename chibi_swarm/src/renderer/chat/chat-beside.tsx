import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ATTACHED_MOST } from '../../contracts/chat.ts';
import { DrawOn, OpenFile, type PictureHere } from './beside.ts';
import type { ChatRoom, Place, RoomState } from './chat-room.ts';
import { placeKey } from './chat-room.ts';
import { FilePanel } from './file-panel.tsx';

const Annotate = lazy(() => import('./annotate.tsx').then(({ Annotate }) => ({ default: Annotate })));

/**
 * What the chat can have over it: a file of the project that was pressed in it, and a picture the person draws circles
 * on. `children` is the chat, told whether a file lies over it. `covered`: the try-out does. `listOpen`: the person
 * looks for another conversation, and the file makes way. `closed`: nothing can be put into the input just now.
 */
export function ChatBeside({ place, state, room, field, covered, closed, listOpen, children }: { place: Place | null; state: RoomState; room: ChatRoom; field: React.RefObject<HTMLTextAreaElement | null>; covered: boolean; closed: boolean; listOpen: boolean; children(hasFile: boolean): React.ReactNode }): React.JSX.Element {
  const chat = place?.chat ?? null;
  const at = place === null ? null : placeKey(place);
  const [file, setFile] = useState<{ readonly chat: string; readonly place: string; readonly from: Element | null } | null>(null);
  /** The picture that is drawn on, and where the person was as they began with it. */
  const [picture, setPicture] = useState<{ readonly at: string; readonly shown: PictureHere } | null>(null);
  /** What was drawn went to the input, and the person goes on there once nothing lies over that any more. */
  const goesOn = useRef(false);
  useEffect(() => {
    if (!goesOn.current || picture !== null || file !== null) return;
    goesOn.current = false;
    field.current?.focus();
  }, [picture, file, field]);
  if (file !== null && (file.chat !== chat || listOpen)) setFile(null);
  if (picture !== null && picture.at !== at) setPicture(null);
  /** The conversation a file lay over: gone on to another one from there, the person is at the input, which could not be reached under the file. */
  const lay = useRef<string | null>(null);
  useEffect(() => {
    if (lay.current !== null && lay.current !== chat && !listOpen) field.current?.focus();
    lay.current = file?.chat ?? null;
  }, [file, chat, listOpen, field]);
  // Where the keyboard is has to be known before the file lies over that.
  const openFile = useMemo(() => (chat === null ? null : (named: string) => setFile({ chat, place: named, from: document.activeElement })), [chat]);
  const full = place !== null && (state.attached.get(placeKey(place))?.length ?? 0) >= ATTACHED_MOST;
  const drawOn = useMemo(() => (at === null || closed ? null : { full, begin: (shown: PictureHere) => setPicture({ at, shown }) }), [at, closed, full]);
  return (
    <DrawOn value={drawOn}>
      <OpenFile value={openFile}>{children(file !== null)}</OpenFile>
      {file !== null && <FilePanel key={file.place} chat={file.chat} place={file.place} room={room} from={file.from} covered={covered} onClose={() => setFile(null)} />}
      {picture !== null && place !== null && (
        <Suspense fallback={null}>
          <Annotate
            picture={picture.shown}
            onClose={() => setPicture(null)}
            onDone={(drawn, words) => {
              const draft = state.drafts.get(placeKey(place)) ?? '';
              room.attach(place, [drawn]);
              room.write(place, draft.trim() === '' ? words : `${draft.trimEnd()}\n${words}`);
              goesOn.current = true;
              setPicture(null);
              setFile(null);
            }}
          />
        </Suspense>
      )}
    </DrawOn>
  );
}
