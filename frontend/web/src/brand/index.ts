/**
 * The product's name and colours, from `brand.json`, so one codebase can ship under another name.
 * The interface fills `{product}` in every translated string with `BRAND.name`; the page titles and
 * the install manifest are written from the same file at build time (see `vite.config.ts`).
 */
import { ASSISTANT_SHORT_NAME, assistantNameFor } from '@slate/ui/src/copilot/assistantName';
import brand from '../../brand.json';

export interface Brand {
  /** As people say it: "Welcome to {product}". */
  name: string;
  /** The browser tab's and the installed app's title. */
  title: string;
  description: string;
  themeColor: string;
  backgroundColor: string;
}

export const BRAND: Brand = brand;

/**
 * What the assistant is called: `{assistant}` in every translated string, and `{assistantShort}` where
 * there is little room. The name itself is the platform's, so a rename happens there, once.
 */
export const ASSISTANT = assistantNameFor(BRAND.name);
export const ASSISTANT_SHORT = ASSISTANT_SHORT_NAME;
