import { create } from 'zustand';
import { received, type CopilotBoardContext, type CopilotElementDetail, type CopilotRan, type FromFrame, type ToFrame } from '../platform/copilotBridge';
import type { CopilotOp } from './tools/ops';

/**
 * The board, from inside Copilot's frame: what it shows, as it last said, and the way to ask it to
 * run a plan, take one back, or read something for a tool. Every request is a message to the board
 * (platform/copilotBridge.ts) answered by id.
 */

export const post = (message: FromFrame) => window.parent.postMessage(message, location.origin);

/** What the board in front of the person shows; null until it says. */
export const useBoard = create<{ board: CopilotBoardContext | null }>(() => ({ board: null }));
export const currentBoard = () => useBoard.getState().board;

/** The longest the frame waits for the board to answer before giving up. */
const PATIENCE = 30_000;

const waiting = new Map<string, (message: ToFrame) => void>();

function ask<T>(message: FromFrame & { id: string }, pick: (answer: ToFrame) => T | undefined): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      waiting.delete(message.id);
      reject(new Error('The board didn’t answer.'));
    }, PATIENCE);
    waiting.set(message.id, (answer) => {
      const value = pick(answer);
      if (value === undefined) return;
      clearTimeout(timer);
      waiting.delete(message.id);
      resolve(value);
    });
    post(message);
  });
}

/** Hands an answer from the board to whoever asked for it. Called by the frame's one listener. */
export function boardAnswered(message: ToFrame): boolean {
  if (message.type === 'copilot:board') {
    useBoard.setState({ board: message.board });
    return true;
  }
  if ((message.type === 'copilot:ran' || message.type === 'copilot:undone' || message.type === 'copilot:answer') && typeof message.id === 'string') {
    waiting.get(message.id)?.(message);
    return true;
  }
  return false;
}

/** Listens for the board's answers, for a frame that has no other listener (tests). */
export function listenToBoard(): () => void {
  const on = (event: MessageEvent) => {
    const message = received<ToFrame>(event);
    if (message) boardAnswered(message);
  };
  window.addEventListener('message', on);
  return () => window.removeEventListener('message', on);
}

const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2)}`);

/** Runs a plan on the board, as one undo step. Resolves with the id to take it back by, and what each operation came to. */
export async function runOnBoard(ops: CopilotOp[]): Promise<{ id: string; ran: CopilotRan }> {
  const id = newId();
  const ran = await ask({ type: 'copilot:run', id, ops }, (a) => (a.type === 'copilot:ran' ? a.ran : undefined));
  return { id, ran };
}

/** Takes back a plan the board ran; false when it can't (another board is open, say). */
export function undoOnBoard(id: string): Promise<boolean> {
  return ask({ type: 'copilot:undo', id }, (a) => (a.type === 'copilot:undone' ? a.ok : undefined));
}

/** Elements of the board in detail: position, size, colours, connections. All of them without ids. */
export function readElements(ids?: string[]): Promise<CopilotElementDetail[]> {
  const id = newId();
  return ask({ type: 'copilot:query', id, what: 'elements', ids }, (a) => (a.type === 'copilot:answer' ? ((a.answer ?? []) as CopilotElementDetail[]) : undefined));
}

/** A picture of the selection, or of the whole board when nothing is selected; null for an empty board. */
export function snapshotBoard(): Promise<{ mediaType: string; data: string } | null> {
  const id = newId();
  return ask({ type: 'copilot:query', id, what: 'snapshot' }, (a) => (a.type === 'copilot:answer' ? ((a.answer ?? null) as { mediaType: string; data: string } | null) : undefined));
}

/** The label of an element, from what the board shows (`[id] kind: "label"`), for a card to name it by. */
export function elementLabel(id: string): string | null {
  const description = currentBoard()?.description ?? '';
  const at = description.indexOf(`[${id}] `);
  if (at < 0) return null;
  const line = description.slice(at, description.indexOf('\n', at) >>> 0 || undefined);
  const quoted = /: "([^"]*)"/.exec(line);
  if (quoted) return quoted[1] || null;
  const connection = /connection: (.*?)(?: \[|$| \(selected\))/.exec(line);
  return connection ? connection[1] : null;
}
