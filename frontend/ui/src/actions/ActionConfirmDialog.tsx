import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '../primitives/alert-dialog';
import { cn } from '../lib/cn';
import type { ActionDef } from './types';
import { useUiT } from '../i18n/useUiT';

export interface ActionConfirmDialogProps {
    action: ActionDef | null;
    onCancel: () => void;
    onConfirm: () => void;
    /**
     * Layering, for a confirmation opened over something that floats above the
     * page. The assistant's panel is the case: at the default `z-50` the panel
     * covered the dialog's buttons.
     */
    layer?: string;
}

/** Shared confirm-dialog rendering for destructive actions — used by ActionBar, ActionMenu, and PageActions. */
export function ActionConfirmDialog({ action, onCancel, onConfirm, layer }: ActionConfirmDialogProps) {
    const { t } = useUiT();
    return (
        <AlertDialog open={action != null} onOpenChange={(open) => !open && onCancel()}>
            <AlertDialogContent className={layer} overlayClassName={layer}>
                <AlertDialogHeader>
                    <AlertDialogTitle>{action?.confirm?.title}</AlertDialogTitle>
                    {action?.confirm?.description && (
                        <AlertDialogDescription>{action.confirm.description}</AlertDialogDescription>
                    )}
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>
                        {action?.confirm?.cancelLabel ?? t('common.cancel')}
                    </AlertDialogCancel>
                    <AlertDialogAction
                        className={cn(
                            action?.variant === 'destructive' &&
                                'bg-destructive text-destructive-foreground hover:bg-destructive/90',
                        )}
                        onClick={onConfirm}
                    >
                        {action?.confirm?.confirmLabel ?? t('common.confirm')}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
