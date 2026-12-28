import { Sign } from './bits.tsx';

/** The bar at the top of each screen of the page: the way back, its name or what it is about, and at the right end the one thing to do. */
export const PageHead = ({ backTo, onBack, title, first = false, children }: { backTo: string; onBack(): void; title?: string; /** It is the first screen: nobody came to it from another one. */ first?: boolean; children?: React.ReactNode }): React.JSX.Element => (
  <header className="dress-head">
    <button type="button" className="btn btn-frame btn-small dress-back" autoFocus={!first} onClick={onBack}>
      <Sign name="back" />
      <span>{backTo}</span>
    </button>
    {title !== undefined && <h1>{title}</h1>}
    {children}
  </header>
);
