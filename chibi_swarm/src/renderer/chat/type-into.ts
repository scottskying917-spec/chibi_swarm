/**
 * Puts words into the input as if the person had typed them there: where the cursor is and in the place of what is
 * marked, or at `at`. So the page hears of them as of any key, they can be taken back like what is typed, and the
 * cursor stands behind them. The input has the keyboard from then on.
 */
export function typeInto(field: HTMLTextAreaElement | null, words: string, at?: number): void {
  if (field === null) return;
  field.focus();
  if (at !== undefined) field.setSelectionRange(at, at);
  // The one way there is to type for somebody: the browser keeps it for just that.
  document.execCommand('insertText', false, words);
}
/** The same in the place of all that is written there. */
export function typeInstead(field: HTMLTextAreaElement | null, words: string): void {
  field?.select();
  typeInto(field, words);
}
