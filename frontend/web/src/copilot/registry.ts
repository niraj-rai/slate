import { createCopilotRegistry, type CopilotRegistry } from '@slate/ui/src/copilot';
import { DiagramPreview, StickiesPreview } from './blocks';
import { ChangesCard } from './cards/ChangesCard';
import { LibraryCard } from './cards/LibraryCard';
import { NextSteps } from './cards/NextSteps';
import { Markdown } from './cards/Markdown';

/**
 * The blocks the app draws itself in Copilot's replies, declared to the server as CanvasBlocks
 * (the server). The server has checked their data, and each card checks it again; the
 * board changes only when the person presses a card's button (ui/CopilotDock.tsx, through
 * ai/place.ts and ai/ops.ts), or as it arrives in Auto, for what takes nothing away.
 */
export function canvasCopilotRegistry(): CopilotRegistry {
  // the engine that draws a preview loads on its first use: fetch it while the frame is idle, so the
  // first reply that offers a diagram doesn't wait for it
  const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 1500));
  idle(() => void Promise.all([import('../dsl/generate'), import('../lib/export')]).catch(() => {}));

  const registry = createCopilotRegistry();
  registry.registerBlock('canvas.diagram-preview', DiagramPreview);
  registry.registerBlock('canvas.stickies-preview', StickiesPreview);
  // what Copilot proposes doing to the board, the library's things it offers, and what to do next
  registry.registerBlock('canvas.changes', ChangesCard);
  registry.registerBlock('canvas.library', LibraryCard);
  registry.registerBlock('canvas.next-steps', NextSteps);
  // a reply with code or collapsible sections (cards/Markdown.tsx): drawn by the frame, never sent by a model
  registry.registerBlock('canvas.markdown', Markdown);
  return registry;
}
