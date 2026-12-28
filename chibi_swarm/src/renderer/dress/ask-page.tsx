import { notDressedWords } from '../../domain/draw-words.ts';
import { tr } from '../../words/tr.ts';
import { AskForm, type AskFormProps, type AskSays } from './ask-form.tsx';

const SAYS: AskSays = {
  wish: tr`想要什麼樣的角色？`,
  hint: tr`寫下髮型、衣服、顏色、個性都可以，想到什麼寫什麼`,
  wishes: [tr`愛看書的貓耳圖書館員，戴圓眼鏡，有點害羞`, tr`賽博龐克風的駭客少女，黑色外套配霓虹藍`, tr`冬天在神社打工的狐狸女孩，活潑愛笑`],
  picture: tr`有圖的話，也可以照圖搭（可以不放）`,
  take: tr`放一張角色圖`,
  given: tr`你放的角色圖`,
  who: tr`請誰幫你搭？`,
  whoName: tr`請誰搭`,
  note: tr`只用衣櫃裡有的東西搭，不會畫圖，用的額度很少。搭好每一樣都能再改。`,
  nobody: tr`現在沒有人能幫忙搭，先去串接一位。`,
  asks: (name) => tr`請 ${name} 搭`,
  goesOn: (name, last) => (last === null ? tr`${name} 正在幫你搭，通常一到三分鐘。可以先去做別的事。` : tr`${name} 正在幫你搭，上次花了 ${last}。可以先去做別的事。`),
  failed: notDressedWords,
};

/** 「AI 幫我搭」: a line of what the character is to be like, a picture, or both; and who is to do it. */
export const AskPage = ({ left, inTheWay, ...form }: Omit<AskFormProps, 'id' | 'says' | 'task'> & { /** So many are not finished that there is no place for one more. */ readonly left: number | null }): React.JSX.Element => (
  <section className="dress-ask-page" aria-label={tr`AI 幫我搭`}>
    <AskForm {...form} id="dress-wish" says={SAYS} task="look" inTheWay={left !== null ? tr`還沒做完的已經有 ${left} 個，放不下新的了。先把幾個存進衣櫃或丟掉。` : inTheWay} />
  </section>
);
