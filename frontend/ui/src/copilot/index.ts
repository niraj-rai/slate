export type {
    CopilotAction,
    CopilotActionVariant,
    CopilotActionsBlock,
    CopilotBlock,
    CopilotBlockRenderer,
    CopilotChoicesBlock,
    CopilotCommand,
    CopilotCommandResult,
    CopilotCommandSummary,
    CopilotCitationsBlock,
    CopilotContext,
    CopilotContribution,
    CopilotConversation,
    CopilotConversationSummary,
    CopilotCustomBlock,
    CopilotFactsBlock,
    CopilotField,
    CopilotFieldOption,
    CopilotFieldWords,
    CopilotFormBlock,
    CopilotMessage,
    CopilotMetricsBlock,
    CopilotNoticeBlock,
    CopilotPageAction,
    CopilotPanelState,
    CopilotWindowMode,
    CopilotPlacement,
    CopilotProgressBlock,
    CopilotRecord,
    CopilotRecordsBlock,
    CopilotRole,
    CopilotSendInput,
    CopilotSkill,
    CopilotStreamEvent,
    CopilotDraft,
    CopilotFollowUp,
    CopilotImage,
    CopilotModel,
    CopilotModelList,
    CopilotMode,
    CopilotSuggestion,
    CopilotSuggestionsBlock,
    CopilotSurfaceBlock,
    CopilotSurfaceDefinition,
    CopilotTableBlock,
    CopilotTextBlock,
    CopilotTransport,
    CopilotTurn,
    CopilotVoiceAdapter,
    CopilotVoiceHandlers,
    CopilotVoiceSession,
    CopilotWidgetBlock,
} from './types';
export { ASSISTANT_NAME, ASSISTANT_SHORT_NAME, assistantNameFor } from './assistantName';
export { createCopilotRegistry, type CopilotRegistry } from './registry';
export { createLocalCopilotStore, noCopilotStore, type CopilotStore } from './storage';
// What to offer after a reply. Shared with `@slate/ui-native`'s panel, so both choose alike.
export { nextPrompts } from './followUps';
export { readCopilotStream } from './stream';
export {
    CopilotProvider,
    useCopilot,
    useOptionalCopilot,
    type CopilotProviderProps,
    type CopilotCommandRun,
} from './CopilotProvider';
export { CopilotPanel } from './CopilotPanel';
// The panel fetched on first use — what an app mounts, unless it needs the panel eagerly.
export { LazyCopilotPanel } from './LazyCopilotPanel';
export { useCopilotActions, useCopilotActionsFrom } from './useCopilotActions';
export { CopilotLauncher, type CopilotLauncherProps } from './CopilotLauncher';
export { useScrollAway } from './useScrollAway';
export { CopilotComposer, type CopilotComposerProps } from './CopilotComposer';
export { CopilotTopBarButton, type CopilotTopBarButtonProps } from './CopilotTopBarButton';
export { CopilotNavButton, type CopilotNavButtonProps } from './CopilotNavButton';
export { CopilotMessageView } from './CopilotMessageView';
export { CopilotBlockView } from './blocks/CopilotBlockView';
export { RichText } from './blocks/RichText';
