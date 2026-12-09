/**
 * Reads a reply's words out of the model's answer while it's still being written: the browser's
 * copy of the platform's CopilotReplyReader. The model answers with one JSON object,
 * `{"reply": "…", "blocks": […]}`; each call returns the words a piece added to the top-level
 * `reply` (or `text`), unescaped, and passes over everything else. What it says is provisional:
 * the reply a turn ends with is read from the finished object.
 */
export class ReplyReader {
  private depth = 0;
  private inString = false;
  private escape = false;
  private unicodeLeft = 0;
  private unicode = '';
  private inReply = false;
  private done = false;
  private readingKey = false;
  private key = '';
  private candidate: string | null = null;
  private replyNext = false;

  read(piece: string): string {
    if (this.done || !piece) return '';
    let said = '';

    for (const c of piece) {
      if (this.done) break;

      if (this.inString) {
        said += this.inStringChar(c);
        continue;
      }

      switch (c) {
        case '"':
          this.inString = true;
          if (this.replyNext && this.depth === 1) {
            this.inReply = true;
            this.replyNext = false;
          } else {
            this.readingKey = this.depth === 1;
            this.key = '';
          }
          break;
        case '{':
        case '[':
          this.depth++;
          this.replyNext = false;
          break;
        case '}':
        case ']':
          this.depth--;
          break;
        case ':':
          this.replyNext = this.depth === 1 && (this.candidate === 'reply' || this.candidate === 'text');
          this.candidate = null;
          break;
        case ',':
          this.replyNext = false;
          this.candidate = null;
          break;
        default:
          // a number, true, false or null where the reply was expected: it isn't a string
          if (!/\s/.test(c)) this.replyNext = false;
      }
    }

    return said;
  }

  /** One character inside a string: what it adds to the reply's words, if anything. */
  private inStringChar(c: string): string {
    if (this.unicodeLeft > 0) {
      this.unicode += c;
      if (--this.unicodeLeft > 0) return '';
      const code = Number.parseInt(this.unicode, 16);
      return Number.isNaN(code) ? '' : this.add(String.fromCharCode(code));
    }

    if (this.escape) {
      this.escape = false;
      if (c === 'u') {
        this.unicodeLeft = 4;
        this.unicode = '';
        return '';
      }
      const escaped: Record<string, string> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f' };
      return this.add(escaped[c] ?? c);
    }

    if (c === '\\') {
      this.escape = true;
      return '';
    }

    if (c === '"') {
      this.inString = false;
      if (this.inReply) {
        this.inReply = false;
        this.done = true;
      } else if (this.readingKey) {
        this.readingKey = false;
        this.candidate = this.key;
      }
      return '';
    }

    return this.add(c);
  }

  private add(c: string): string {
    if (this.inReply) return c;
    if (this.readingKey) this.key += c;
    return '';
  }
}

/** The model's object, from whatever it wrote around it (a fence, a sentence): null when there's none. */
export function parseAnswer(written: string): Record<string, unknown> | null {
  let text = written.trim();
  if (text.startsWith('```')) {
    const firstNewline = text.indexOf('\n');
    if (firstNewline >= 0) {
      const body = text.slice(firstNewline + 1);
      const closing = body.lastIndexOf('```');
      text = (closing >= 0 ? body.slice(0, closing) : body).trim();
    }
  }
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * The JSON written so far with what is still open closed (the string being written, then each
 * object and array), so a half-written answer parses: the browser's copy of the platform's
 * CopilotDrafts.Close. Null when it is broken, or there is no object yet.
 */
export function closeJson(written: string): string | null {
  const start = written.indexOf('{');
  if (start < 0) return null;
  const json = written.slice(start);
  const open: string[] = [];
  let inString = false;
  let escape = false;

  for (let i = 0; i < json.length; i++) {
    const c = json[i];
    if (inString) {
      if (escape) escape = false;
      else if (c === '\\') escape = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '{') open.push('}');
    else if (c === '[') open.push(']');
    else if (c === '}' || c === ']') {
      if (open.pop() !== c) return null;
      if (!open.length) return json.slice(0, i + 1);
    }
  }

  let text = json;
  if (inString) {
    // a half-written escape would end the string wrongly: drop it
    if (escape) text = text.slice(0, -1);
    else text = text.replace(/(?<!\\)((?:\\\\)*)\\u[0-9a-fA-F]{0,3}$/, '$1');
    text += '"';
  }
  text = text.trimEnd();
  if (text.endsWith(',')) text = text.slice(0, -1);
  else if (text.endsWith(':')) text += 'null';
  return text + open.reverse().join('');
}

/** The last of Canvas's own blocks in a half-written answer: what is being drawn, so far. Unchecked: to show, never to act on. */
export function peekDraft(written: string, renderers: readonly string[]): { renderer: string; data: Record<string, unknown> } | null {
  const closed = closeJson(written);
  if (!closed) return null;
  try {
    const answer = JSON.parse(closed) as { blocks?: unknown };
    const blocks = Array.isArray(answer.blocks) ? answer.blocks : [];
    const last = blocks[blocks.length - 1] as { kind?: unknown; renderer?: unknown; data?: unknown } | undefined;
    if (!last || last.kind !== 'custom' || typeof last.renderer !== 'string' || !renderers.includes(last.renderer)) return null;
    if (!last.data || typeof last.data !== 'object' || Array.isArray(last.data)) return null;
    return { renderer: last.renderer, data: last.data as Record<string, unknown> };
  } catch {
    return null;
  }
}
