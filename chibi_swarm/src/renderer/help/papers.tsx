import { useEffect, useRef, useState } from 'react';
import type { Vendor } from '../../contracts/activity.ts';
import type { AppAsk, AppReply, Paper, PaperText } from '../../contracts/app-api.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { cardsOf, faces, onlyBy, type PaperCard } from '../../domain/paper-cards.ts';
import { useLink } from '../chat/link-card.tsx';
import { ModelWords } from '../chat/words.tsx';
import { Popover } from '../frame/popover.tsx';
import { HeadPicture } from '../frame/room-toolbar.tsx';
import { Roving } from '../frame/roving.tsx';
import { Sure } from '../frame/sure.tsx';
import { HEAD, Install } from './install.tsx';
import { tr } from '../../words/tr.ts';

/** The rules and skills the four read by themselves: to be looked at. Rules are changed only where the person keeps them; a skill can be put in, and taken away. */

export type Ask = <A extends AppAsk>(ask: A) => Promise<AppReply<A['type']>>;

const namesOf = (vendors: readonly Vendor[]): string => vendors.map((vendor) => NAMES[vendor]).join(tr`、`);

const Readers = ({ by }: { by: readonly Vendor[] }): React.JSX.Element => (
  <span className="paper-readers" role="img" aria-label={tr`${namesOf(by)}會讀`} title={tr`${namesOf(by)}會讀`}>
    {by.map((vendor) => (
      <HeadPicture key={vendor} vendor={vendor} size="card" />
    ))}
  </span>
);

/** `others`: the copies of the same skill, this one among them. `onGone`: it was taken away. */
function Reading({ paper, others, onOther, ask, openLink, onBack, onGone }: { paper: Paper; others: PaperCard; onOther(paper: Paper): void; ask: Ask; openLink(url: string): Promise<boolean>; onBack(): void; onGone(): void }): React.JSX.Element {
  const [asks, setAsks] = useState(false);
  const [isStuck, setIsStuck] = useState(false);
  const bin = useRef<HTMLButtonElement>(null);
  const remove = (): void => {
    setIsStuck(false);
    void ask({ type: 'skill-remove', id: paper.id }).then((reply) => (reply.ok ? onGone() : setIsStuck(true)));
  };
  // A paper of a project can be anyone's: where an address in it leads is shown first, as in the chat.
  const [link, onLink] = useLink({ link: openLink });
  const [read, setRead] = useState<PaperText | 'gone' | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  useEffect(() => back.current?.focus(), []);
  // From one copy to another only the words change: whoever chose it with the keys stays where they are.
  useEffect(() => {
    setRead(null);
    setAsks(false);
    setIsStuck(false);
    let isOver = false;
    void ask({ type: 'paper-read', id: paper.id }).then((reply) => {
      if (!isOver) setRead(reply.ok ? reply.value : 'gone');
    });
    return () => void (isOver = true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paper.id]);
  const text = read === null || read === 'gone' ? '' : read.text;
  const without = onlyBy(others, paper);
  const head = HEAD.exec(text);
  return (
    <div className="paper-reading">
      <div className="paper-bar">
        <button ref={back} type="button" className="btn btn-plain btn-small" onClick={onBack}>
          {tr`回清單`}
        </button>
        <strong>{paper.name}</strong>
        <button type="button" className="btn btn-plain btn-small" onClick={() => void ask({ type: 'paper-show', id: paper.id })}>
          {tr`在資料夾裡顯示`}
        </button>
        {paper.removable && (
          <button ref={bin} type="button" className="btn btn-plain btn-small" aria-haspopup="dialog" aria-expanded={asks} onClick={() => setAsks(!asks)}>
            {tr`移除‖技能`}
          </button>
        )}
        {asks && (
          <Popover at={bin} edge="right" label={tr`移除「${paper.name}」`} role="dialog" onClose={() => setAsks(false)}>
            <Sure asks={tr`要移除「${paper.name}」嗎？`} says={without.length > 0 ? tr`移除後，${namesOf(without)} 就不會再照著做。它會放到資源回收筒，後悔還找得回來。` : tr`只移除這一份，${namesOf(paper.readBy)} 還會照另一份做。它會放到資源回收筒，後悔還找得回來。`} does={tr`移除‖技能`} onDo={remove} onClose={() => setAsks(false)} />
          </Popover>
        )}
      </div>
      {others.length > 1 && (
        <div className="paper-copies">
          <p>{tr`這個名字的技能有 ${others.length} 份，放在不同的地方，內容可能不一樣。點一份來看：`}</p>
          <Roving role="radiogroup" aria-label={tr`要看哪一份`}>
            {others.map((one) => (
              <button key={one.id} type="button" role="radio" aria-checked={one.id === paper.id} onClick={() => one.id !== paper.id && onOther(one)}>
                <Readers by={one.readBy} />
                {others.some((other) => other !== one && String(other.readBy) === String(one.readBy)) && <small>{one.place}</small>}
              </button>
            ))}
          </Roving>
        </div>
      )}
      {isStuck && <p role="alert">{tr`沒有移除：它可能剛被改過、正被別的程式用著，或放的地方沒有資源回收筒。回清單再點開它試一次。`}</p>}
      {paper.place !== paper.name && <p className="paper-place">{paper.place}</p>}
      {read === null && <p className="paper-none">{tr`正在打開…`}</p>}
      {read === 'gone' && <p className="paper-none">{tr`打不開，可能已經搬走或刪掉了。`}</p>}
      {text !== '' && (
        <div className="paper-text" tabIndex={0} aria-label={paper.name}>
          {head !== null && <pre>{head[1]}</pre>}
          <ModelWords text={head === null ? text : text.slice(head[0].length)} onLink={onLink} />
          {(read as PaperText).cut && <p className="paper-none">{tr`後面還有，太長了沒有全部顯示。`}</p>}
        </div>
      )}
      {read !== null && read !== 'gone' && text === '' && <p className="paper-none">{tr`裡面是空的。`}</p>}
      {link}
    </div>
  );
}

/** What there is of each kind: first of this project, then of every one. */
const KINDS: readonly { readonly kind: Paper['kind']; readonly name: string; readonly says: string; readonly none: string; readonly here: string; readonly everywhere: string }[] = [
  {
    kind: 'skill',
    name: tr`技能`,
    says: tr`技能是寫給 AI 看的說明書，教它怎麼做一件事。遇到那件事，它會自己拿出來照著做。`,
    none: tr`現在一個都沒有。沒有也能正常工作。`,
    here: tr`這個專案的技能`,
    everywhere: tr`每個專案都用的技能`,
  },
  {
    kind: 'rule',
    name: tr`規則‖AI`,
    says: tr`規則是 AI 每次工作前都會先讀的提醒，例如「回答用中文」。這裡只能看，不會改到它。`,
    none: tr`現在一份都沒有。沒有也能正常工作。`,
    here: tr`這個專案的規則`,
    everywhere: tr`每個專案都用的規則`,
  },
];

export function Papers({ project, ask, openLink }: { project: { readonly key: string; readonly label: string } | null; ask: Ask; openLink(url: string): Promise<boolean> }): React.JSX.Element {
  const [papers, setPapers] = useState<readonly Paper[] | 'failed' | null>(null);
  const [open, setOpen] = useState<Paper | 'install' | null>(null);
  /** Counts up with each time something was put in or taken away. */
  const [stamp, setStamp] = useState(0);
  const key = project?.key ?? null;
  useEffect(() => {
    let isOver = false;
    void ask({ type: 'papers', project: key }).then((reply) => {
      if (!isOver) setPapers(reply.ok ? reply.value : 'failed');
    });
    return () => void (isOver = true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, stamp]);
  const anew = (): void => {
    setOpen(null);
    setStamp((was) => was + 1);
  };
  const all = papers === null || papers === 'failed' ? [] : papers;
  if (open === 'install') return <Install project={project} papers={all} ask={ask} openLink={openLink} onBack={anew} />;
  const its = open === null ? null : (cardsOf(all).find((card) => card.includes(open)) ?? ([open] as const));
  if (open !== null && its !== null) return <Reading key={its[0].id} paper={open} others={its} onOther={setOpen} ask={ask} openLink={openLink} onBack={() => setOpen(null)} onGone={anew} />;
  return (
    <div className="papers">
      {papers === null && <p className="paper-none">{tr`正在找…`}</p>}
      {papers === 'failed' && <p className="paper-none">{tr`現在讀不到，等一下再打開看看。`}</p>}
      {papers !== null &&
        papers !== 'failed' &&
        KINDS.map(({ kind, name, says, none, here, everywhere }) => {
          const own = cardsOf(papers.filter((paper) => paper.kind === kind));
          const parts = [
            { name: here, all: own.filter(([paper]) => !paper.everywhere) },
            { name: everywhere, all: own.filter(([paper]) => paper.everywhere) },
          ].filter((part) => part.all.length > 0);
          return (
            <section key={kind} className="papers-kind" aria-label={name}>
              <header>
                <h2>{name}</h2>
                {kind === 'skill' && (
                  <button type="button" className="btn btn-confirm btn-small" onClick={() => setOpen('install')}>
                    {tr`安裝技能`}
                  </button>
                )}
                <p className="papers-say">{says}</p>
              </header>
              {parts.length === 0 && <p className="paper-none">{none}</p>}
              {parts.map((part) => (
                <section key={part.name} aria-label={part.name}>
                  <h3>
                    {part.name}
                    <small>{part.all.length}</small>
                  </h3>
                  <ul>
                    {part.all.map((card) => ({ card, paper: card[0] })).map(({ card, paper }) => (
                      <li key={paper.id}>
                        <button type="button" onClick={() => setOpen(paper)}>
                          <span className="paper-about">
                            <b>{paper.name}</b>
                            <span>{paper.does ?? (paper.place === paper.name ? tr`寫在專案資料夾裡` : paper.place)}</span>
                          </span>
                          <Readers by={faces(card)} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </section>
          );
        })}
    </div>
  );
}
