import type { ComponentType } from 'react';
import type { Permission } from '../rbac/types';
import type { WidgetSize } from '../widgets/types';

/**
 * The framework's model of a conversational assistant.
 *
 * Deliberately transport-agnostic and product-agnostic. An application built on
 * this platform gets the same assistant surface — the same panel, the same
 * history, the same rich replies — by supplying a {@link CopilotTransport} and
 * nothing else. What the assistant *knows* is the product's business; what it
 * *looks and behaves like* is the platform's, and that split is what stops
 * every product growing its own chat window with its own bugs.
 */

// ── Rich content ─────────────────────────────────────────────────────────────

/**
 * One piece of an assistant reply.
 *
 * A reply is a list of blocks rather than a string, and that is the central
 * decision in this file. A string can only ever be read; a block can be a
 * table someone sorts, a form someone fills in, a record someone opens, or a
 * dashboard widget that goes on refreshing while the conversation continues.
 *
 * The set below is the platform's — every product gets these without writing
 * any of them. Anything a product invents is a {@link CopilotCustomBlock},
 * resolved through the block registry, so a new kind of answer is a component
 * registered in one place rather than a change to this union.
 */
export type CopilotBlock =
    | CopilotTextBlock
    | CopilotFactsBlock
    | CopilotRecordsBlock
    | CopilotTableBlock
    | CopilotMetricsBlock
    | CopilotProgressBlock
    | CopilotChoicesBlock
    | CopilotFormBlock
    | CopilotActionsBlock
    | CopilotWidgetBlock
    | CopilotSurfaceBlock
    | CopilotCitationsBlock
    | CopilotNoticeBlock
    | CopilotSuggestionsBlock
    | CopilotCustomBlock;

/**
 * Prose.
 *
 * `text` carries a deliberately small subset of markdown — emphasis, code
 * spans, links, and one level of bullet or numbered list. Not a full renderer,
 * because a model's output is untrusted input and a full renderer is a much
 * larger surface to get wrong. See `blocks/RichText.tsx`.
 */
export interface CopilotTextBlock {
    kind: 'text';
    text: string;
}

/** A short label/value list — the shape of "here is what I found about this". */
export interface CopilotFactsBlock {
    kind: 'facts';
    title?: string;
    facts: { label: string; value: string; hint?: string }[];
}

/**
 * Records the person can open.
 *
 * The single most useful block in a business assistant: an answer that ends in
 * "…and here are the four applications" is only an answer if the four are
 * clickable. `url` is a route in the host application, resolved by the same
 * navigate function the shell uses.
 */
export interface CopilotRecordsBlock {
    kind: 'records';
    title?: string;
    records: CopilotRecord[];
}

export interface CopilotRecord {
    id: string;
    title: string;
    subtitle?: string;
    /** Lucide icon name, resolved through the icon registry. */
    icon?: string;
    /** Right-aligned status word, rendered as a StatusBadge. */
    status?: string;
    /** In-app route. Omitted for a record that has no page of its own. */
    url?: string;
}

/** Tabular data. Scrolls inside itself — the panel is narrow and stays narrow. */
export interface CopilotTableBlock {
    kind: 'table';
    title?: string;
    columns: { key: string; label: string; align?: 'left' | 'right' }[];
    rows: Record<string, string | number | null>[];
    /** Shown under the table when the answer was truncated. */
    footnote?: string;
}

/** A row of figures. The chat equivalent of the KPI band. */
export interface CopilotMetricsBlock {
    kind: 'metrics';
    metrics: { label: string; value: string; delta?: string; tone?: 'neutral' | 'positive' | 'negative' }[];
}

/** A bounded quantity — a limit used, a stage reached, a document set completed. */
export interface CopilotProgressBlock {
    kind: 'progress';
    label: string;
    value: number;
    max: number;
    hint?: string;
}

/**
 * A question the assistant is asking back.
 *
 * Choosing submits the choice as the person's next turn, so the conversation
 * reads as a conversation afterwards rather than as a form that happened.
 */
export interface CopilotChoicesBlock {
    kind: 'choices';
    prompt?: string;
    multiple?: boolean;
    options: { value: string; label: string; description?: string }[];
}

/**
 * Structured input, collected in the panel.
 *
 * The reason this exists rather than "the assistant links you to the form":
 * half of what an assistant is asked to do is start something — raise a
 * lead, book a call back, request a document — and bouncing someone to a page
 * loses the conversation they were having. The submission comes back through
 * the transport as a turn, so the server still owns what actually happens.
 */
export interface CopilotFormBlock {
    kind: 'form';
    title?: string;
    description?: string;
    submitLabel?: string;
    fields: CopilotField[];
}

/**
 * One input, in a form the assistant drew or a command a module declared.
 *
 * The English text is required and is what the server is told. Each `…Key`
 * beside it is optional: a translation key qualified as `namespace:key`, the
 * same convention as `CopilotSuggestion.labelKey`. The card shows the key's
 * translation when the catalog has it, and the English text when it does not —
 * never the raw key. A form the server drew arrives already in the person's
 * language and carries no keys; they are for fields declared in code.
 */
export type CopilotField =
    | (CopilotFieldWords & { kind: 'text'; placeholder?: string; placeholderKey?: string; required?: boolean })
    | (CopilotFieldWords & {
          kind: 'textarea';
          placeholder?: string;
          placeholderKey?: string;
          required?: boolean;
      })
    | (CopilotFieldWords & { kind: 'number'; min?: number; max?: number; step?: number; required?: boolean })
    | (CopilotFieldWords & { kind: 'date'; required?: boolean })
    | (CopilotFieldWords & { kind: 'select'; options: CopilotFieldOption[]; required?: boolean })
    | (CopilotFieldWords & { kind: 'switch' });

/** What every field has: its name, and the words drawn around it. */
export interface CopilotFieldWords {
    name: string;
    label: string;
    /** Translation key for `label`, as `namespace:key`. */
    labelKey?: string;
    help?: string;
    /** Translation key for `help`, as `namespace:key`. */
    helpKey?: string;
}

/** One choice in a `select`. The value is sent; the label is shown. */
export interface CopilotFieldOption {
    value: string;
    label: string;
    /** Translation key for `label`, as `namespace:key`. The server is told the value, never this. */
    labelKey?: string;
}

/** Buttons. What the assistant suggests doing next. */
export interface CopilotActionsBlock {
    kind: 'actions';
    actions: CopilotAction[];
}

/**
 * Something the person can set in motion from a reply.
 *
 * `navigate` and `copy` are handled by the framework; `submit` goes back through
 * the transport as another turn; `custom` is handed to the host's action
 * handler, which is how a product wires a button to code the platform has never
 * heard of.
 */
export type CopilotAction =
    | { type: 'navigate'; label: string; to: string; icon?: string; variant?: CopilotActionVariant }
    | {
          type: 'submit';
          label: string;
          prompt: string;
          payload?: Record<string, unknown>;
          icon?: string;
          variant?: CopilotActionVariant;
      }
    | { type: 'copy'; label: string; value: string; icon?: string; variant?: CopilotActionVariant }
    | { type: 'external'; label: string; href: string; icon?: string; variant?: CopilotActionVariant }
    | {
          type: 'custom';
          label: string;
          action: string;
          payload?: Record<string, unknown>;
          icon?: string;
          variant?: CopilotActionVariant;
      }
    | {
          /**
           * One of the actions the screen offered — see {@link CopilotPageAction}.
           *
           * The only action a reply can carry that changes something, and the
           * reason it is safe to take from a model: it names an action the page
           * already had, it always asks first, and it runs the page's own
           * handler as the person. The server drops one naming anything the
           * turn's screen did not offer.
           */
          type: 'page';
          label: string;
          action: string;
          icon?: string;
          variant?: CopilotActionVariant;
      }
    | {
          /**
           * One of the application's commands — see {@link CopilotCommand} —
           * with whatever the assistant already knows filled in.
           *
           * Drawn as a card the person reads and can edit before anything
           * happens: every input, the values the assistant chose, and the
           * button that runs it as them. The server drops one naming a command
           * the console did not offer, or an input the command does not have.
           */
          type: 'command';
          label: string;
          command: string;
          args?: Record<string, string | number | boolean | null>;
          icon?: string;
          variant?: CopilotActionVariant;
      };

export type CopilotActionVariant = 'default' | 'secondary' | 'outline' | 'ghost' | 'destructive';

/**
 * A dashboard widget, rendered inside the conversation.
 *
 * The product already declares its widgets; a copilot that could not show one
 * would mean drawing the same pipeline chart twice, in two component trees,
 * from two queries. Referenced by id so the widget's own permission still
 * applies — a widget someone may not see on a dashboard is not one the
 * assistant may show them in a chat.
 */
export interface CopilotWidgetBlock {
    kind: 'widget';
    widgetId: string;
    size?: WidgetSize;
    title?: string;
}

/**
 * A whole page of the application, embedded in the conversation.
 *
 * "Surface" rather than "page" because it is not a route: it is a component the
 * host registered under a name, so what the assistant can embed is a decision
 * somebody made once, not whatever route a model happened to name. That
 * distinction is the whole security argument — a model that can name a route
 * can name `/settings/security`.
 */
export interface CopilotSurfaceBlock {
    kind: 'surface';
    surfaceId: string;
    title?: string;
    params?: Record<string, string>;
    /** Roughly how tall to give it. The surface scrolls inside that. */
    height?: 'auto' | 'medium' | 'tall';
}

/** Where the answer came from. Knowledge articles, documents, records. */
export interface CopilotCitationsBlock {
    kind: 'citations';
    citations: { id: string; label: string; url?: string; detail?: string }[];
}

/**
 * A caveat the reply must carry with it.
 *
 * Regulated products need somewhere to put "this is an estimate, not an offer",
 * and a paragraph of text is not that somewhere — it reads as part of the
 * answer and gets skimmed with it.
 */
export interface CopilotNoticeBlock {
    kind: 'notice';
    tone: 'info' | 'warning' | 'danger' | 'success';
    title?: string;
    text: string;
}

/**
 * Follow-up questions, offered under a reply.
 *
 * Choosing one sends it as the person's next turn — exactly as if they had
 * typed it, which is what makes them safe to take from a model. Live only on
 * the latest reply: a question suggested three answers ago is about a
 * conversation that has moved on.
 */
export interface CopilotSuggestionsBlock {
    kind: 'suggestions';
    suggestions: { label: string; prompt?: string }[];
}

/** Whatever this product invented. Resolved through the block registry. */
export interface CopilotCustomBlock {
    kind: 'custom';
    /** Registered renderer name, conventionally `{module}.{name}`. */
    renderer: string;
    data: unknown;
    title?: string;
}

// ── Conversation ─────────────────────────────────────────────────────────────

export type CopilotRole = 'user' | 'assistant';

export interface CopilotMessage {
    id: string;
    role: CopilotRole;
    /**
     * The plain-text form of this message.
     *
     * Always present, on both roles, even when the interesting part is in
     * `blocks`. It is what a screen reader announces, what a search over the
     * transcript matches, and what gets sent back to the model as history —
     * three things that should not each need their own flattening rule.
     */
    text: string;
    /** The rendered form. A message with none renders as its `text`. */
    blocks?: CopilotBlock[];
    createdAt: string;
    /**
     * Set when the turn failed. The message stays in the transcript rather than
     * vanishing, because a question that got no answer is still a question the
     * person asked and may want to retry.
     */
    error?: string;
    /**
     * Whether this message's interactive blocks have already been used.
     *
     * A form submitted twice is two leads. Recorded per message rather than per
     * block: a reply is one offer to act, and once it has been acted on the
     * whole of it is history.
     */
    resolved?: boolean;
    /**
     * A reply that arrived just now, in this panel, while the mode was `auto`:
     * its blocks apply themselves (CopilotBlockRenderer's `auto`). Never set on a
     * reply loaded from history, so opening an old conversation changes nothing.
     */
    auto?: boolean;
    /**
     * A turn the person did not type: what a command they ran reported back.
     * Drawn as a line in the transcript rather than as their speech bubble.
     */
    event?: boolean;
    /**
     * A reply still being written. Its text grows as the words arrive, and it
     * is replaced by the finished reply — which is the one kept.
     */
    streaming?: boolean;
    /** Pictures the person attached, shown on their turn while the conversation is open. */
    images?: CopilotImage[];
}

export interface CopilotConversationSummary {
    id: string;
    title: string;
    updatedAt: string;
}

export interface CopilotConversation extends CopilotConversationSummary {
    messages: CopilotMessage[];
    createdAt: string;
}

// ── Talking to a server ──────────────────────────────────────────────────────

/**
 * Where the assistant is being asked from.
 *
 * Sent with every turn. An assistant that does not know which screen it was
 * opened on has to be told in words — "the application I'm looking at" means
 * nothing to it — which is the difference between an assistant and a search box
 * with a friendly tone.
 */
export interface CopilotContext {
    /** Current route. */
    path?: string;
    /** Module the route belongs to, when the shell knows. */
    module?: string;
    /**
     * What the screen is for, from its route's `description`. Without it the
     * assistant has only the path to go on, and "explain this screen" became
     * a guess from a URL.
     */
    screen?: string;
    /** The record on screen, when there is one. */
    record?: { type: string; id: string; label?: string };
    /** Anything else the host wants to add. Serialised as-is. */
    extra?: Record<string, unknown>;
    /**
     * What the person could do from this screen, which a reply may offer as a
     * button. Filled by the provider from what the page registered with
     * {@link CopilotPageAction}; a host does not set it.
     */
    actions?: { id: string; label: string; description?: string }[];
    /**
     * What the person can do anywhere in the application, which a reply may
     * offer as a card. Filled by the provider from the commands it was given,
     * filtered to this person's permissions; a host does not set it.
     */
    commands?: CopilotCommandSummary[];
    /**
     * Where the person is, as an IANA zone ("Asia/Kolkata"). Sent with every
     * turn so "today" means their day; the server works the date out from it,
     * with its own clock. Filled in by the provider.
     */
    timeZone?: string;
}

/**
 * A command as the server is told about it: no handler, just its shape — and
 * its English words, never a translation. See `summariseCommands`.
 */
export interface CopilotCommandSummary {
    id: string;
    label: string;
    description: string;
    inputs?: { name: string; label: string; kind: CopilotField['kind']; required?: boolean; options?: string[] }[];
    destructive?: boolean;
}

/**
 * Something the person can do in the application, from the assistant.
 *
 * <b>Declared once, by the module that owns it, and available everywhere.</b>
 * A page action belongs to a screen; a command does not — "record a payment on
 * loan 123" is something to say from the dashboard. It names what it needs,
 * the assistant fills in what it knows, and the person sees every value in a
 * card and changes any of them before pressing the button.
 *
 * <b>It runs as the person.</b> `run` calls the application's own API, which
 * checks exactly what it checks when the same thing is done from its page —
 * the permission here only decides whether the command is offered at all. The
 * assistant never runs anything: it proposes, and the card is the confirmation.
 */
export interface CopilotCommand {
    /** Stable, dotted, owned by the module: `servicing.recordPayment`. */
    id: string;
    /** What the card is titled and the button says. English: it is what the server is told. */
    label: string;
    /**
     * Translation key for `label`, qualified as `namespace:key` — the same
     * convention as `CopilotSuggestion.labelKey`. The card's title, its button
     * and the destructive confirmation use the translation when the catalog has
     * it, and `label` when it does not. The server is always told `label`.
     */
    labelKey?: string;
    /** For the assistant: what happens, to what, and when it is the right thing to offer. English. */
    description: string;
    /**
     * Translation key for `description`, as `labelKey`. The card shows it under
     * the title; the server is told `description`, in English, whatever the
     * person's language — the model works in English and replies in theirs.
     */
    descriptionKey?: string;
    /** Only offered to somebody who holds this. */
    permission?: Permission | Permission[];
    /** What it needs. Shown, filled and editable in the card. */
    inputs?: CopilotField[];
    /** Money moves, a customer is told, a decision is recorded. Asks once more before it runs. */
    destructive?: boolean;
    /** Calls the application's API as the person. Throw to report failure in its words. */
    run: (args: Record<string, unknown>) => Promise<CopilotCommandResult | void>;
}

/** What a command reports back, for the card and for the assistant's next turn. */
export interface CopilotCommandResult {
    /** One sentence saying what happened: "Payment of 1,200 recorded on LN-2026-000041." */
    summary?: string;
    /** Where the thing it made or changed lives, for an "Open" link. */
    path?: string;
}

/**
 * Something the screen in front of the person can do, offered to the assistant.
 *
 * Registered by the page with `useCopilotActions`, while it is mounted and
 * while the action is available — a step already taken, or one this person may
 * not take, is simply not offered. The assistant may then suggest it as a
 * button; pressing that asks for confirmation and calls `run`, which is the
 * same handler the page's own button calls. The assistant never runs anything:
 * the person does, as themselves.
 */
export interface CopilotPageAction {
    /** Stable and short, like `applications.kyc.start`. Sent to the server. */
    id: string;
    /** What the button says, and what the assistant is told it does. */
    label: string;
    /** One line more, for the assistant: what happens, and to what. */
    description?: string;
    /** Only offered to someone who holds this. */
    permission?: Permission | Permission[];
    /** Money moves, a customer is told, something cannot be undone. Drawn in the destructive colour. */
    destructive?: boolean;
    /**
     * `form` when running it only opens the page's own form for the person to
     * complete — recording a payment, logging a call. Not confirmed first,
     * because the form is the confirmation, and not reported as done, because
     * nothing has been. Defaults to `change`.
     */
    kind?: 'change' | 'form';
    /**
     * The question asked before it runs. Always asked — this only words it.
     * Defaults to the label and "Suggested by the assistant. It runs as you."
     */
    confirm?: { title?: string; description?: string; confirmLabel?: string };
    run: () => void | Promise<unknown>;
}

/** A picture attached to a turn: its media type and its bytes, base64 (no `data:` prefix). */
export interface CopilotImage {
    mediaType: string;
    data: string;
}

/** One turn, as the transport receives it. */
export interface CopilotSendInput {
    conversationId?: string;
    /** What the person typed, or the label of what they chose. */
    text: string;
    /**
     * Structured data accompanying the turn — a submitted form, a chosen option,
     * a custom action's payload. Separate from `text` so the server does not
     * have to parse a sentence to recover the fields it drew itself.
     */
    payload?: Record<string, unknown>;
    context?: CopilotContext;
    /**
     * Pictures attached to the turn, when the provider accepts them
     * (`acceptImages`). The platform's server sends them to the model with the
     * question and does not keep them.
     */
    images?: CopilotImage[];
    /**
     * The model the person chose in the picker, one of `listModels`. Left out
     * when they chose none, or chose the one that answers anyway: the server
     * answers on its own then.
     */
    model?: string;
    /**
     * How far the assistant may act, when the product offers modes
     * (`CopilotProviderProps.modes`). Left out when it doesn't.
     */
    mode?: CopilotMode;
}

/**
 * How far the assistant may act on the product, chosen by the person.
 *
 * - `manual`: it answers and explains, and offers nothing to apply;
 * - `interactive`: it offers what it made, and the person applies it (the default);
 * - `auto`: what it made is applied as soon as it arrives, and can be undone there.
 */
export type CopilotMode = 'manual' | 'interactive' | 'auto';

/** A model the picker offers: what a turn names it by, and what the person reads. */
export interface CopilotModel {
    id: string;
    label: string;
}

/** The picker's models, and the one answering when none is chosen. No models, no picker. */
export interface CopilotModelList {
    models: CopilotModel[];
    default: string;
}

/**
 * Something that happened while a turn was being answered.
 *
 * `text` is more of the reply's words; `tool` is the assistant looking
 * something up, by the tool's registered name — a name for a log, not for
 * the person.
 */
export type CopilotStreamEvent =
    { kind: 'text'; text: string } | { kind: 'tool'; name: string } | ({ kind: 'draft' } & CopilotDraft);

/**
 * A product block the assistant is still writing, in `auto` mode: its renderer
 * and its data so far. Provisional and unchecked, so it is for showing what is
 * coming (a diagram growing on the board), never for acting on: the finished
 * reply's block is what is applied. See CopilotProviderProps.onDraft.
 */
export interface CopilotDraft {
    renderer: string;
    data: Record<string, unknown>;
}

/** What comes back. */
export interface CopilotTurn {
    /** The conversation this turn belongs to — the server assigns one on the first turn. */
    conversationId: string;
    /** Set when the server named the conversation, usually on the first turn. */
    title?: string;
    message: CopilotMessage;
}

/**
 * The seam between the platform's assistant surface and a product's server.
 *
 * Only `send` is required. Everything else is a capability: a deployment with no
 * server-side history simply has none, and the panel hides the history sidebar
 * rather than showing an empty one.
 */
export interface CopilotTransport {
    send(input: CopilotSendInput, options: { signal: AbortSignal }): Promise<CopilotTurn>;
    /**
     * The same turn, told as it happens: the reply's words as they are
     * written, and each thing looked up on the way. Resolves with the finished
     * turn, as `send` does.
     *
     * Optional: the panel uses it where it is there and `send` where it is not,
     * so a transport that cannot stream loses nothing but the wait. Over the
     * platform's server, ask `/platform/copilot/turns` with
     * `Accept: text/event-stream` and hand the response to `readCopilotStream`.
     */
    stream?(
        input: CopilotSendInput,
        options: { signal: AbortSignal; onEvent: (event: CopilotStreamEvent) => void },
    ): Promise<CopilotTurn>;
    /**
     * The models the person may choose from, for the composer's picker. Over
     * the platform's server, `GET /platform/copilot/models`. Optional: without
     * it, or with fewer than two models, there is no picker.
     */
    listModels?(): Promise<CopilotModelList>;
    listConversations?(): Promise<CopilotConversationSummary[]>;
    /**
     * The same list a page at a time, back to the first conversation, over
     * `GET /platform/copilot/conversations/page`. Used instead of
     * `listConversations` when given, with "Show older" under the list:
     * the plain list stops at a hundred.
     */
    listConversationsPage?(
        page: number,
        limit: number,
    ): Promise<{ items: CopilotConversationSummary[]; total: number }>;
    loadConversation?(id: string): Promise<CopilotConversation>;
    deleteConversation?(id: string): Promise<void>;
    renameConversation?(id: string, title: string): Promise<void>;
}

// ── Voice ────────────────────────────────────────────────────────────────────

/**
 * The voice seam.
 *
 * Declared now and implemented later, on purpose. The panel, the transcript and
 * the transport were designed once — with a microphone in mind — so that adding
 * speech is registering an adapter rather than rebuilding the surface around a
 * second input method. A deployment with no adapter shows no microphone, and
 * nothing about the chat experience changes.
 */
export interface CopilotVoiceAdapter {
    /** Shown in the composer's tooltip, e.g. "Dictate" or "Talk to the assistant". */
    label?: string;
    start(handlers: CopilotVoiceHandlers): Promise<CopilotVoiceSession>;
}

export interface CopilotVoiceHandlers {
    /** Words so far. Rendered in the composer, not yet sent. */
    onPartial(text: string): void;
    /** A finished utterance. Sent as a turn. */
    onFinal(text: string): void;
    onError(error: Error): void;
}

export interface CopilotVoiceSession {
    stop(): void;
}

// ── What a module contributes ────────────────────────────────────────────────

/**
 * A module's side of the assistant.
 *
 * The same bargain as widgets, reports and tours: the module declares, the host
 * collects, and nothing keeps a central list. A module dropped from the build
 * takes its prompts with it.
 */
export interface CopilotContribution {
    /** Prompts offered as chips when a conversation is empty, or on this module's screens. */
    suggestions?: CopilotSuggestion[];
    /**
     * What this module can be asked to do, in one line each.
     *
     * Sent to the server with the turn as capability hints. A model told what
     * exists answers "can you do X" correctly; one that is not, guesses.
     */
    skills?: CopilotSkill[];
    /** What this module lets somebody do from the assistant, from anywhere. */
    commands?: CopilotCommand[];
    /** Questions to offer after a reply about one of this module's records. See CopilotFollowUp. */
    followUps?: CopilotFollowUp[];
}

/**
 * A question to offer after a reply that names one of this module's records.
 *
 * <b>Contextual, and without asking the model.</b> A reply about a loan used to
 * be followed by "What needs me today?" — the screen's prompts, because the
 * model offered no follow-ups of its own and nothing else knew what the reply
 * was about. Every record a person can quote has a reference, so the reference
 * in the reply says which record it was about, and its module says what people
 * ask next about one of those.
 */
export interface CopilotFollowUp {
    /** The reference prefix it is for: `LN` for LN-2026-000020. */
    reference?: string;
    /**
     * Words that say a reply was about this — `goal`, `budget`, `net worth` —
     * for a product whose people talk about things rather than quote them.
     *
     * A member asking about their money never types GOA-2026-000001; the reply
     * talks about "your holiday goal". Matched as whole words, ignoring case,
     * and ranked by where in the reply they first appear, so what the reply
     * was mostly about leads. A reference, when one matched, comes first.
     */
    topics?: string[];
    /** What the chip says. `{reference}` is replaced with the record's. */
    label: string;
    /** The label's key in the host's catalogue, for a translated product. */
    labelKey?: string;
    /** What is sent, when it is not the label. `{reference}` is replaced too. */
    prompt?: string;
    /** The prompt's key in the host's catalogue. */
    promptKey?: string;
    icon?: string;
    /** Only offered to somebody who holds this. */
    permission?: Permission | Permission[];
}

export interface CopilotSuggestion {
    id: string;
    label: string;
    /**
     * Translation key for `label`, qualified as `namespace:key` — the same
     * convention as `NavItemConfig.labelKey`. Optional: without it, or when the
     * catalog lacks it, `label` is shown as written.
     */
    labelKey?: string;
    /** What is actually sent. Defaults to the (translated) label. */
    prompt?: string;
    /** Translation key for `prompt`, as `labelKey`. */
    promptKey?: string;
    icon?: string;
    /** Offered only on this route and its descendants. Omitted means everywhere. */
    path?: string;
    permission?: Permission | Permission[];
}

export interface CopilotSkill {
    id: string;
    label: string;
    /** Translation key for `label`, qualified as `namespace:key`, as `CopilotSuggestion.labelKey`. */
    labelKey?: string;
    description: string;
    /** Translation key for `description`, as `labelKey`. */
    descriptionKey?: string;
    permission?: Permission | Permission[];
}

// ── Host registrations ───────────────────────────────────────────────────────

/** A product-defined block renderer. */
export type CopilotBlockRenderer<TData = unknown> = ComponentType<{
    data: TData;
    title?: string;
    /** The reply it is in, for a renderer that acts on it. */
    messageId?: string;
    /** The reply has already been acted on: a renderer with a button goes read-only. */
    spent?: boolean;
    /** Marks the reply as acted on, so its buttons cannot be pressed twice. */
    resolve?: () => void;
    /**
     * Apply it now, without waiting for a press: the reply has just arrived in
     * `auto` mode and hasn't been acted on. A renderer that can act on its own
     * does so once, then calls `resolve`; one that can't ignores this.
     */
    auto?: boolean;
}>;

/** A product page the assistant may embed. See {@link CopilotSurfaceBlock}. */
export interface CopilotSurfaceDefinition {
    id: string;
    title?: string;
    permission?: Permission | Permission[];
    component: ComponentType<{ params: Record<string, string> }>;
}

/**
 * How the panel is showing.
 *
 * `docked` is a full-height column at the right edge, solid, for working
 * beside a page. `floating` is a glass window over the corner, for a quick
 * question without giving up the width. `expanded` fills the screen with the
 * history open, for a long piece of work. Docked and floating are the two
 * "windows" a person moves between with Pop out / Dock; expanded always
 * returns to whichever of them they came from.
 */
export type CopilotPanelState = 'closed' | 'docked' | 'floating' | 'expanded';

/** The two non-expanded shapes, between which Pop out / Dock moves the panel. */
export type CopilotWindowMode = Extract<CopilotPanelState, 'docked' | 'floating'>;

/**
 * Where the control that opens the assistant lives.
 *
 * `topbar` (the default) is a "Copilot" button in PageShell's top bar, beside
 * notifications: always in the same place on every page, never over content,
 * and it opens the docked column beside the page. Icon only on a phone.
 * PageShell renders it itself, so a shell gets a control without the app
 * mounting one. `floating` is a button over the bottom-right corner, which is
 * the shape people know and which withdraws while they scroll; it opens the
 * floating window. `sidebar` is a row in the app's nav (CopilotNavButton),
 * which never covers anything and never moves; it opens docked.
 *
 * None is right for everyone, so it is a choice rather than a decision made
 * here.
 */
export type CopilotPlacement = 'topbar' | 'floating' | 'sidebar';
