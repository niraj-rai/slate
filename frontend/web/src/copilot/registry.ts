import { createCopilotRegistry, type CopilotRegistry } from '@slate/ui/src/copilot';
import { DiagramPreview, StickiesPreview } from './blocks';

/**
 * The blocks the app draws itself in Copilot's replies, declared to the server as CanvasBlocks
 * (the server). The server has checked their data; the board changes only when the
 * person presses the block's button (ui/CopilotDock.tsx, through ai/place.ts).
 */
export function canvasCopilotRegistry(): CopilotRegistry {
  // the engine that draws a preview loads on its first use: fetch it while the frame is idle, so the
  // first reply that offers a diagram doesn't wait for it
  const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 1500));
  idle(() => void Promise.all([import('../dsl/generate'), import('../lib/export')]).catch(() => {}));

  const registry = createCopilotRegistry();
  registry.registerBlock('canvas.diagram-preview', DiagramPreview);
  registry.registerBlock('canvas.stickies-preview', StickiesPreview);
  return registry;
}
