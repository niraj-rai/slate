import type { CopilotBlockRenderer, CopilotSurfaceDefinition } from './types';

/**
 * What a product has taught the assistant to draw.
 *
 * Two things live here, and both are the same argument: the assistant renders
 * what a server told it to render, so the set of things it *can* render has to
 * be a list somebody wrote down. A renderer name that is not registered draws
 * a small "this build cannot show that" note; a surface id that is not
 * registered embeds nothing. Neither falls back to interpreting the payload,
 * because interpreting a payload from a model is how a chat window becomes an
 * execution surface.
 */
export interface CopilotRegistry {
    /** A product-defined block renderer, keyed by the name servers will send. */
    registerBlock<TData>(name: string, renderer: CopilotBlockRenderer<TData>): void;
    getBlock(name: string): CopilotBlockRenderer | undefined;

    /** A page of the application the assistant may embed inline. */
    registerSurface(surface: CopilotSurfaceDefinition): void;
    getSurface(id: string): CopilotSurfaceDefinition | undefined;
    getSurfaces(): CopilotSurfaceDefinition[];
}

export function createCopilotRegistry(): CopilotRegistry {
    const blocks = new Map<string, CopilotBlockRenderer>();
    const surfaces = new Map<string, CopilotSurfaceDefinition>();

    return {
        registerBlock(name, renderer) {
            if (blocks.has(name)) {
                // The same reasoning as the widget registry: a silent second
                // registration shows up as the wrong panel in the right place,
                // which is the hardest kind of bug to be told about.
                throw new Error(`Assistant block renderer '${name}' is already registered.`);
            }
            blocks.set(name, renderer as CopilotBlockRenderer);
        },
        getBlock: (name) => blocks.get(name),

        registerSurface(surface) {
            if (surfaces.has(surface.id)) {
                throw new Error(`Assistant surface '${surface.id}' is already registered.`);
            }
            surfaces.set(surface.id, surface);
        },
        getSurface: (id) => surfaces.get(id),
        getSurfaces: () => [...surfaces.values()],
    };
}
