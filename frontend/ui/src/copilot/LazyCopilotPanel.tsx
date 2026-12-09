import { Suspense, lazy, useEffect, useState } from 'react';
import { useCopilot } from './CopilotProvider';

const loadPanel = () => import('./CopilotPanel');
const CopilotPanel = lazy(() => loadPanel().then((m) => ({ default: m.CopilotPanel })));

/**
 * The Copilot panel, fetched when it is first wanted rather than in every
 * page's first download.
 *
 * The panel — the conversation, its rich blocks, forms, command cards and the
 * composer — is most of Copilot's weight, and most visits never open it. The
 * provider and the launcher stay where they were: every page registers its
 * actions and prompts with the provider, and the button has to be there from
 * the first paint.
 *
 * Fetched while the browser is idle, so the first open does not wait on the
 * network; mounted on the first open, and kept, so closing still animates and
 * reopening is instant. Renders nothing until then — which is what the panel
 * itself renders while closed.
 */
export function LazyCopilotPanel() {
    const { panelState } = useCopilot();
    const open = panelState !== 'closed';
    const [wanted, setWanted] = useState(open);

    useEffect(() => {
        if (open) setWanted(true);
    }, [open]);

    useEffect(() => {
        const idle = window.requestIdleCallback ?? ((run: () => void) => window.setTimeout(run, 2000));
        const cancel = window.cancelIdleCallback ?? window.clearTimeout;
        const handle = idle(() => void loadPanel());
        return () => cancel(handle);
    }, []);

    if (!wanted && !open) return null;

    return (
        <Suspense fallback={null}>
            <CopilotPanel />
        </Suspense>
    );
}
