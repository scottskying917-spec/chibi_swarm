import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app.tsx';
import { keepDecor } from './decor-clock.ts';
import { marksIn } from './marks.ts';
import { languageNow, TAGS } from '../words/tr.ts';

document.documentElement.lang = TAGS[languageNow()];
marksIn(languageNow());
keepDecor();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// The board's type, and the one over the heads: there before either is first shown, and not in the way of the rest.
void document.fonts.load('400 12px "jf-openhuninn"');
