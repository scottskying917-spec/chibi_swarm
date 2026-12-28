import { use, useId, useState } from 'react';
import type { ChatCommand, ChatEventOf } from '../../contracts/chat.ts';
import { filesOf } from '../../domain/chat-view.ts';
import { NAMES } from '../../domain/name-tags.ts';
import { FILES_AT_ONCE, type Wants } from '../../domain/pending.ts';
import { OpenFile } from './beside.ts';
import './wants.css';
import { tr } from '../../words/tr.ts';

/** What a card of the chat asks for, in full, and the form for what it wants to know. */

export type Replies = Extract<ChatCommand, { type: 'answer-question' }>['answers'];
type Question = ChatEventOf<'question'>['items'][number];

/** A file by its path from the project's folder; one outside the project is marked as that. `opens`: one in it can be looked at from here. */
export function FilePath({ file, opens = false }: { file: { readonly path: string; readonly inProject: boolean }; opens?: boolean }): React.JSX.Element {
  const open = use(OpenFile);
  if (opens && open !== null && file.inProject) {
    return (
      <button type="button" className="file-path file-opens" title={tr`打開來看`} onClick={() => open(file.path)}>
        {file.path}
      </button>
    );
  }
  return (
    <span className={file.inProject ? 'file-path' : 'file-path file-outside'}>
      {!file.inProject && <b>{tr`專案外面`}</b>}
      {file.inProject && file.path === '.' ? tr`整個專案資料夾` : file.path}
    </span>
  );
}

export function WantsPart({ wants }: { wants: Wants }): React.JSX.Element {
  const files = filesOf(wants);
  return (
    <div className="wants">
      {wants.helper !== null && <p className="wants-line">{tr`來做「${wants.helper}」的隊友在問`}</p>}
      {files.length === 1 && (
        <p className="wants-line">
          {/* With a command it is where that runs. */}
          {wants.command !== null && tr`位置：`}
          <FilePath file={files[0]!} />
        </p>
      )}
      {files.length > 1 && (
        <ul className={`wants-box wants-files${files.length <= FILES_AT_ONCE ? ' wants-whole' : ''}`} tabIndex={0} aria-label={tr`全部 ${files.length} 個檔案`}>
          {files.map((file, at) => (
            <li key={at}>
              <FilePath file={file} />
            </li>
          ))}
        </ul>
      )}
      {wants.begins !== undefined && (
        <>
          <p className="wants-line">
            {tr`由誰做：`}
            <b>{NAMES[wants.begins.vendor]}</b>
            {wants.begins.model !== null && tr`（${wants.begins.model}）`}
            {wants.begins.then !== undefined && tr`，他不能用時由 ${wants.begins.then.map((vendor) => NAMES[vendor]).join(tr`、`)} 接手`}
          </p>
          <pre className="wants-box wants-task" tabIndex={0} aria-label={tr`要請它做的事`}>
            {wants.begins.task}
          </pre>
          {wants.begins.pictures === true && <p className="wants-line">{tr`你這次附上的圖片也會一起給他看。`}</p>}
        </>
      )}
      {wants.command !== null && (
        <pre className="wants-box" tabIndex={0} aria-label={tr`指令全文`}>
          {wants.command}
        </pre>
      )}
      {wants.url !== null && (
        <pre className="wants-box" tabIndex={0} aria-label={tr`網址全文`}>
          {wants.url}
        </pre>
      )}
      {wants.uses !== undefined && (
        <>
          <p className="wants-line">
            {tr`工具：`}
            <b>{wants.uses.tool}</b>
            {wants.uses.from !== null && tr`（來自外掛「${wants.uses.from}」）`}
          </p>
          {wants.uses.given === '' ? (
            <p className="wants-line">{tr`沒有交給它任何內容`}</p>
          ) : (
            <pre className="wants-box" tabIndex={0} aria-label={tr`交給工具的全部內容`}>
              {wants.uses.given}
            </pre>
          )}
        </>
      )}
      {wants.chained && <p className="wants-line wants-warning">{tr`這一次會連續做好幾件事`}</p>}
      {wants.unseen && <p className="wants-line wants-warning">{tr`這裡沒辦法把要做的事完整顯示出來，所以不能按同意。可以先拒絕，再請它說清楚、分小一點做。`}</p>}
    </div>
  );
}

/** What was picked and written, by the question; the ones with neither are not there. A map: what a question goes by is the vendor's to choose. */
export type Filled = ReadonlyMap<string, { readonly picked: readonly string[]; readonly text: string }>;
const NOTHING = { picked: [], text: '' };

/** One choice pressed: of several that can go together it is taken or put back, else it takes the place of the one before. */
export function picked(question: Pick<Question, 'id' | 'many'>, filled: Filled, option: string): Filled {
  const was = filled.get(question.id) ?? NOTHING;
  const now = !question.many ? [option] : was.picked.includes(option) ? was.picked.filter((one) => one !== option) : [...was.picked, option];
  return new Map(filled).set(question.id, { ...was, picked: now });
}

/** The answers as they are sent, or null while a question has none. */
export function repliesOf(questions: readonly Pick<Question, 'id'>[], filled: Filled): Replies | null {
  const answers = questions.map(({ id }) => ({ item: id, picked: [...(filled.get(id)?.picked ?? [])], text: filled.get(id)?.text.trim() || null }));
  return answers.every((one) => one.picked.length > 0 || one.text !== null) ? answers : null;
}

/** The questions of a card with their choices and a line to write in. `still`: it takes no press just now. `held`: it can be filled in, and not sent just now. `was`: what was filled in when it was last drawn; `onFill` is told of it from then on. */
export function QuestionForm({ questions, name, still, held, was, onFill, onReply }: { questions: readonly Question[]; name: string; still: boolean; held: boolean; was?: Filled | undefined; onFill?(filled: Filled): void; onReply(answers: Replies): void }): React.JSX.Element {
  const id = useId();
  // Its own as well: once answered it is still drawn for a moment, and what was held of it is let go of by then.
  const [filled, setFilled] = useState<Filled>(was ?? new Map());
  const fill = (now: Filled): void => {
    setFilled(now);
    onFill?.(now);
  };
  const replies = repliesOf(questions, filled);
  return (
    <div className="questions">
      {questions.map((question) => (
        <fieldset key={question.id} className="question" disabled={still}>
          <legend className="question-text">{question.text}</legend>
          {question.options.map((option) => (
            <label key={option.id} className="question-choice">
              <input
                type={question.many ? 'checkbox' : 'radio'}
                name={`${id}:${question.id}`}
                checked={filled.get(question.id)?.picked.includes(option.id) ?? false}
                onChange={() => fill(picked(question, filled, option.id))}
              />
              {option.label}
            </label>
          ))}
          <input
            type="text"
            className="question-field"
            maxLength={2000}
            aria-label={question.options.length > 0 ? tr`補充：${question.text}` : question.text}
            placeholder={question.options.length > 0 ? tr`也可以自己寫` : tr`寫下你的回答`}
            value={filled.get(question.id)?.text ?? ''}
            onChange={(event) => fill(new Map(filled).set(question.id, { ...(filled.get(question.id) ?? NOTHING), text: event.target.value }))}
          />
        </fieldset>
      ))}
      <div className="pending-answers">
        <button type="button" className="btn-answer btn-answer-yes" aria-label={tr`${name}：送出回答`} disabled={still || replies === null} aria-disabled={held || undefined} onClick={() => !held && replies !== null && onReply(replies)}>
          {tr`送出回答`}
        </button>
      </div>
    </div>
  );
}
