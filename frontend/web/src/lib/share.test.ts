import { describe, expect, it } from "vitest";
import { decodeShareHash, encodeShareLink } from "./share";
import type { XDrawFile } from "../types";

const toHash = (link: string) => link.slice(link.indexOf("#"));

describe("share links", () => {
  it("round-trips a board", async () => {
    const file = {
      type: "slate",
      version: 1,
      elements: [],
      appState: {},
    } as unknown as XDrawFile;
    expect(await decodeShareHash(toHash(await encodeShareLink(file)))).toEqual(
      file,
    );
  });

  it("refuses a link that unpacks to far more than any board", async () => {
    // ~100 MB of spaces compresses to about 100 KB
    const huge = `{"type":"slate","elements":[]${" ".repeat(100 * 1024 * 1024)}}`;
    const packed = new Uint8Array(
      await new Response(
        new Blob([huge])
          .stream()
          .pipeThrough(new CompressionStream("deflate-raw")),
      ).arrayBuffer(),
    );
    let bin = "";
    for (let i = 0; i < packed.length; i += 0x8000)
      bin += String.fromCharCode(...packed.subarray(i, i + 0x8000));
    const hash = `#share=${btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
    expect(await decodeShareHash(hash)).toBeNull();
  }, 60_000);
});
