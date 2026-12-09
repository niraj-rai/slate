/**
 * WebSocket connection to the live-session relay, with reconnects. It moves frames only;
 * session.ts encrypts and decrypts them.
 */
import { Reassembler, S_ERROR, authFrame, split } from './protocol';

export type RelayStatus = 'connecting' | 'open' | 'offline' | 'unavailable';

export interface RelayHandlers {
  /** A whole frame (chunks already put back together). */
  frame(data: Uint8Array): void;
  status(s: RelayStatus): void;
  /** Called on every (re)connection, before any frame of it arrives. */
  open(): void;
}

const MIN_DELAY = 1000;
const MAX_DELAY = 30_000;

export class RelayClient {
  private ws: WebSocket | null = null;
  private delay = MIN_DELAY;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private failures = 0;
  private closed = false;
  private msgId = 1;
  private readonly url: string;
  private readonly auth: string;
  private readonly write: string | undefined;
  private readonly handlers: RelayHandlers;
  private readonly onOnline = () => this.reconnectNow();
  private readonly onOffline = () => {
    this.handlers.status('offline');
    this.ws?.close();
  };

  /** `write`: the edit link's write secret; without it the relay lets this connection only watch. */
  constructor(base: string, roomId: string, auth: string, write: string | undefined, handlers: RelayHandlers) {
    // the join token goes in the first frame, never in the URL, which servers and proxies log
    this.url = `${base}/rooms/${roomId}`;
    this.auth = auth;
    this.write = write;
    this.handlers = handlers;
    window.addEventListener('online', this.onOnline);
    window.addEventListener('offline', this.onOffline);
    this.connect();
  }

  get isOpen() {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /** Sends a frame, split into chunks when large. Dropped while disconnected (the session re-syncs on reconnect). */
  send(data: Uint8Array) {
    if (!this.isOpen) return;
    for (const part of split(data, this.msgId++)) this.ws!.send(part as Uint8Array<ArrayBuffer>);
  }

  close() {
    this.closed = true;
    clearTimeout(this.timer);
    window.removeEventListener('online', this.onOnline);
    window.removeEventListener('offline', this.onOffline);
    this.ws?.close(1000, 'left');
    this.ws = null;
  }

  private connect() {
    if (this.closed) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      this.handlers.status('offline');
      return;
    }
    this.handlers.status('connecting');
    const ws = new WebSocket(this.url);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    const reasm = new Reassembler();
    let opened = false;
    ws.onopen = () => {
      opened = true;
      ws.send(authFrame(this.auth, this.write) as Uint8Array<ArrayBuffer>);
      this.failures = 0;
      this.delay = MIN_DELAY;
      this.handlers.open();
      this.handlers.status('open');
    };
    ws.onmessage = (ev) => {
      if (!(ev.data instanceof ArrayBuffer)) return;
      try {
        const whole = reasm.push(new Uint8Array(ev.data));
        if (whole) this.handlers.frame(whole);
      } catch {
        /* a broken chunk: drop it */
      }
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.closed) return;
      if (!opened) this.failures++;
      if (navigator.onLine === false) this.handlers.status('offline');
      // the first failure may be a blip; after that, say the relay can't be reached
      else this.handlers.status(this.failures >= 2 ? 'unavailable' : 'connecting');
      this.schedule();
    };
  }

  private schedule() {
    clearTimeout(this.timer);
    const wait = this.delay * (0.75 + Math.random() * 0.5);
    this.delay = Math.min(MAX_DELAY, this.delay * 2);
    this.timer = setTimeout(() => this.connect(), wait);
  }

  private reconnectNow() {
    if (this.closed || this.isOpen) return;
    clearTimeout(this.timer);
    this.delay = MIN_DELAY;
    this.connect();
  }
}

/** The error code in an ERROR frame. */
export const errorCode = (data: Uint8Array) => (data[0] === S_ERROR ? new TextDecoder().decode(data.subarray(1)) : null);
