/** Test setup for jsdom: canvas text measurement and a Blob that can stream. */
import { Blob as NodeBlob } from 'node:buffer';

// jsdom has no canvas: measure text at a fixed 0.55 × font size per character
// (the same estimate the renderer uses for arrow labels)
const fakeContext = {
  font: '16px sans-serif',
  measureText(text: string) {
    const size = parseFloat(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1] ?? '16');
    return { width: text.length * size * 0.55 } as TextMetrics;
  },
};
HTMLCanvasElement.prototype.getContext = (() => fakeContext) as unknown as HTMLCanvasElement['getContext'];

// jsdom's Blob has no .stream(); the importers inflate data with Blob → DecompressionStream
globalThis.Blob = NodeBlob as unknown as typeof Blob;
