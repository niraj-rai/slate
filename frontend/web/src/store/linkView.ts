import { create } from 'zustand';
import type { ShareRole } from '../platform/sharing';

/** A board opened from a link without being kept here (store/boards.ts): what it is, while it's open. */
export interface LinkView {
  token: string;
  organisation: string | null;
  name: string;
  /** What the link gives: an edit link lets the board's organisation's people edit, once signed in. */
  role: ShareRole;
}

export const useLinkView = create<{ view: LinkView | null }>(() => ({ view: null }));
