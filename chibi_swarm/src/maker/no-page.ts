/**
 * The drawing program asks the page for its canvases, some of them while it loads. A helper has no page: there it gets
 * canvases without one. Where there are none at all (a test, the main process) nothing is drawn, and what asks while it
 * loads gets something that says yes to everything. Loaded before the program (`shelf.ts`).
 */

let onCard = true;
/**
 * Whether the next canvases are drawn on by the graphics card. It is several times as fast, but the page has to wait for
 * the card then too: what is drawn while something moves is drawn without it.
 */
export function drawOnCard(yes: boolean): void {
  onCard = yes;
}

const outside = globalThis as { document?: unknown; Path2D?: unknown; DOMMatrix?: unknown };

if (outside.document === undefined) {
  if (typeof OffscreenCanvas === 'undefined') {
    const nothing: object = new Proxy(function () {}, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : nothing), apply: () => nothing, construct: () => nothing, set: () => true });
    outside.document = { createElement: () => nothing };
    outside.Path2D ??= nothing;
    outside.DOMMatrix ??= nothing;
  } else {
    // As small as one can be: whoever asks says how large it is to be.
    outside.document = {
      createElement: () => {
        const canvas = new OffscreenCanvas(1, 1);
        if (onCard) return canvas;
        const pen = canvas.getContext.bind(canvas) as (kind: string, more?: object) => unknown;
        return Object.assign(canvas, { getContext: (kind: string, more?: object) => pen(kind, { ...more, willReadFrequently: true }) });
      },
    };
  }
}
