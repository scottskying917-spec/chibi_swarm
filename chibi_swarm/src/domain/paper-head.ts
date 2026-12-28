/** What a skill says of itself in the lines at its top, between two of `---`: what it is called, and what it is for. */

/** So much of a description is told: a skill's own can be a page long. */
const DOES_MOST = 300;

const unquoted = (value: string): string => {
  const quoted = /^(["'])(.*)\1$/s.exec(value);
  return (quoted === null ? value : quoted[1] === '"' ? quoted[2]!.replace(/\\(["\\])/g, '$1') : quoted[2]!.replaceAll("''", "'")).trim();
};

/** The lines at its top, each under its name in small letters and with its quotes; those lines as they are; and what stands under them. Of a text that was cut in its top there is only that much of it. */
export function fieldsOf(text: string): { readonly fields: Readonly<Record<string, string>>; readonly head: string; readonly body: string } {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const begun = lines[0]?.trim() === '---';
  const closed = begun ? lines.findIndex((line, at) => at > 0 && line.trim() === '---') : -1;
  const end = begun && closed === -1 ? lines.length : closed;
  const told: Record<string, string> = Object.create(null) as Record<string, string>;
  const head = end === -1 ? [] : lines.slice(1, end);
  let key: string | null = null;
  for (const line of head) {
    const begins = /^([\w-]+):\s*(.*)$/.exec(line);
    if (begins !== null) {
      key = begins[1]!.toLowerCase();
      // 「>」 and 「|」: what is said stands in the lines below.
      told[key] = /^[>|][+-]?$/.test(begins[2]!.trim()) ? '' : begins[2]!.trim();
    } else if (key !== null && /^\s+\S/.test(line)) told[key] = `${told[key]} ${line.trim()}`.trim();
  }
  return { fields: told, head: head.join('\n'), body: lines.slice(end + 1).join('\n') };
}

export function headOf(text: string): { readonly name: string | null; readonly does: string | null } {
  const { fields } = fieldsOf(text);
  const said = (key: string): string | null => unquoted(fields[key] ?? '') || null;
  const does = said('description');
  return { name: said('name')?.slice(0, 80) ?? null, does: does !== null && does.length > DOES_MOST ? `${does.slice(0, DOES_MOST)}…` : does };
}
