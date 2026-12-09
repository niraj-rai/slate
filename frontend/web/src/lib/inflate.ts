/** Far above any real board; stops a small file or link that unpacks to gigabytes from freezing the tab. */
const MAX_UNPACKED_BYTES = 64 * 1024 * 1024;

/** Decompresses, giving up once the output passes the size limit. */
export async function inflateLimited(
  data: Uint8Array,
  format: CompressionFormat = "deflate-raw",
): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([data as BlobPart])
    .stream()
    .pipeThrough(new DecompressionStream(format))
    .getReader();
  const parts: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_UNPACKED_BYTES) {
      await reader.cancel();
      throw new Error("This diagram is too large to open.");
    }
    parts.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
