/**
 * The arrows up and down at the input go through what the person said before, as a terminal does: up to what is older,
 * down to what is newer, and past the last of it back to what they had begun to write. What they change on the way is
 * there as they left it until something else was said. In words of several lines the arrows are the cursor's first: only
 * where it can go no further that way do they turn to the next.
 */

type Field = Pick<HTMLTextAreaElement, 'value' | 'selectionStart' | 'selectionEnd' | 'setSelectionRange'>;
export type StepParts = {
  /** What was said before, the oldest first. */
  words(): readonly string[];
  /** Is on the page by the time it comes back. */
  write(text: string): void;
  /** Whether what is written takes up one line only. */
  isOneLine(): boolean;
  /** Runs `work` once the key has done to the cursor what it does by itself. */
  after(work: () => void): void;
};
export type Steps = {
  /** `by`: -1 for what is older, 1 for what is newer. `key`: where it is written. Whether the key has done its work by that. */
  press(by: -1 | 1, key: string, field: Field, parts: StepParts): boolean;
  /** What is written there goes out: the next time they begin again from the newest. */
  over(key: string): void;
};

/** One who goes through it: what was said when they began, all of that as they have it with what was at the input before as the last, and where they are. */
type On = { readonly said: string; readonly all: string[]; at: number };

export function createSteps(): Steps {
  /** By where it is written: they can go on in another conversation in between. */
  const ons = new Map<string, On>();

  function step(by: -1 | 1, on: On, field: Field, parts: StepParts): void {
    on.at += by;
    const text = on.all[on.at]!;
    parts.write(text);
    // At once: any later, it would take the cursor from where the person has moved it meanwhile.
    if (field.value === text) field.setSelectionRange(text.length, text.length);
  }

  return {
    press(by, key, field, parts) {
      const at = field.selectionStart;
      if (at !== field.selectionEnd) return false;
      const words = parts.words();
      const said = words.join('\0');
      let on = ons.get(key);
      // Something was said since: they begin again, from the newest.
      if (on?.said !== said) on = undefined;
      const isAsPut = on !== undefined && field.value === on.all[on.at] && at === field.value.length;
      const end = words.length;
      if (on === undefined) on = { said, all: [...words, field.value], at: end };
      // They took all of it away: from the newest again, and what they had begun is still at the end.
      else if (field.value === '' && by === -1) {
        if (on.at === end) on.all[end] = '';
        on.at = end;
      }
      // One that was said is not lost with its words taken away.
      else if (field.value !== '' || on.at === end) on.all[on.at] = field.value;
      if (by === 1 ? on.at === end : end === 0) return false;
      // Above the oldest there is none: in words of several lines the key is the cursor's.
      if (by === -1 && on.at === 0) return parts.isOneLine();
      ons.set(key, on);
      const [mine, { value }] = [on, field];
      // As it was put there, one press after the other goes on through them.
      if (isAsPut || value === '' || parts.isOneLine()) {
        step(by, mine, field, parts);
        return true;
      }
      parts.after(() => {
        if (field.value === value && field.selectionStart === at && field.selectionEnd === at) step(by, mine, field, parts);
      });
      return false;
    },
    over: (key) => void ons.delete(key),
  };
}

/** Whether what is written in it takes up one line only, also where a long one runs on over the next. */
export function isOneLine(field: HTMLTextAreaElement): boolean {
  const style = getComputedStyle(field);
  return field.scrollHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) < parseFloat(style.lineHeight) * 1.5;
}
