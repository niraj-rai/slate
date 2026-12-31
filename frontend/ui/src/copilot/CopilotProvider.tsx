/**
 * The assistant's runtime: which conversation is open, what has been said in
 * it, and what happens when somebody says something else.
 *
 * Everything a product supplies arrives here as props — the transport, the
 * suggestions its modules declared, the registry of blocks and surfaces it can
 * draw, the navigate function, and (later) a voice adapter. The panel and the
 * blocks read this context and nothing else, which is what lets the same panel
 * ship in Lending, in Money, and in whatever is built next.
 */
import { ASSISTANT_NAME, ASSISTANT_SHORT_NAME } from './assistantName';
import { COPILOT_LOAD_FAILED, COPILOT_SEND_FAILED, COPILOT_STOPPED } from './errors';
import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
    type ReactNode,
} from 'react';
import { checkPermission } from '../rbac/types';
import { useOptionalPermissions } from '../rbac/PermissionProvider';
import { normalizePath } from '../layout/navPath';
import type { WidgetRegistry } from '../widgets/registry';
import { createCopilotRegistry, type CopilotRegistry } from './registry';
import { createLocalCopilotStore, noCopilotStore, type CopilotStore } from './storage';
import { ActionConfirmDialog } from '../actions/ActionConfirmDialog';
import { useUiT } from '../i18n/useUiT';
import { deviceTimeZone, summariseCommands, withOffered } from './turnContext';
import type {
    CopilotAction,
    CopilotPlacement,
    CopilotContext,
    CopilotConversation,
    CopilotConversationSummary,
    CopilotCommand,
    CopilotCommandSummary,
    CopilotMessage,
    CopilotPageAction,
    CopilotPanelState,
    CopilotImage,
    CopilotModel,
    CopilotModelList,
    CopilotMode,
    CopilotDraft,
    CopilotSendInput,
    CopilotStreamEvent,
    CopilotWindowMode,
    CopilotFollowUp,
    CopilotSuggestion,
    CopilotTransport,
    CopilotVoiceAdapter,
} from './types';

interface CopilotContextValue {
    // ── The surface ──────────────────────────────────────────────────────────
    panelState: CopilotPanelState;
    open: () => void;
    close: () => void;
    toggle: () => void;
    expand: () => void;
    /** Into the full-height column at the right edge. */
    dock: () => void;
    /** Out into a floating window over the corner. */
    float: () => void;
    /** Back from expanded to whichever window the person came from. */
    restore: () => void;
    /** The window the panel opens in and collapses back to. */
    windowMode: CopilotWindowMode;
    historyOpen: boolean;
    toggleHistory: () => void;
    /** Where the control that opens this lives. See CopilotPlacement. */
    placement: CopilotPlacement;
    /**
     * The column a PageShell reserves for the docked panel once it is wide
     * enough (1024 px of shell). The panel renders into it instead of over the
     * page; null means there is no room and docked stays an overlay.
     */
    dockTarget: HTMLElement | null;
    setDockTarget: (el: HTMLElement | null) => void;
    setPlacement: (placement: CopilotPlacement) => void;

    // ── The conversation ─────────────────────────────────────────────────────
    conversations: CopilotConversationSummary[];
    /** Older conversations the server has that `conversations` does not, yet. */
    olderConversations: number;
    /** Brings the next page of them. */
    showOlderConversations: () => Promise<void>;
    activeConversationId: string | undefined;
    messages: CopilotMessage[];
    /** True from the moment a turn is sent until its reply lands or fails. */
    thinking: boolean;
    /**
     * True while the assistant is looking something up and has not started
     * writing — on a transport that streams. The thinking row says so.
     */
    lookingUp: boolean;
    send: (
        text: string,
        payload?: Record<string, unknown>,
        options?: { event?: boolean; images?: CopilotImage[] },
    ) => Promise<void>;
    /** Whether the composer offers to attach pictures. See CopilotProviderProps.acceptImages. */
    acceptImages: boolean;
    /**
     * The models the composer's picker offers (`transport.listModels`); empty
     * means no picker. Asked each time the panel opens.
     */
    models: CopilotModel[];
    /** The model the next turn answers on: the person's choice, else the server's default. */
    model: string | undefined;
    /** Chooses the model for this and later turns, remembered in this browser. */
    chooseModel: (id: string) => void;
    /** The product's own control beside the model picker. See CopilotProviderProps.composerExtra. */
    composerExtra?: ReactNode;
    /** Whether the person chooses a mode. See CopilotProviderProps.modes. */
    modesOffered: boolean;
    /** How far the assistant may act on the next turn: `interactive` unless the person chose otherwise. */
    mode: CopilotMode;
    /** Chooses the mode for this and later turns, remembered in this browser. */
    chooseMode: (mode: CopilotMode) => void;
    /** Abandons the turn in flight. The question stays in the transcript. */
    cancel: () => void;
    startNew: () => void;
    openConversation: (id: string) => Promise<void>;
    deleteConversation: (id: string) => Promise<void>;
    /** Marks a reply's interactive blocks as spent, so a form cannot be submitted twice. */
    resolveMessage: (messageId: string) => void;

    // ── What the product supplied ────────────────────────────────────────────
    /** Suggestions that apply on the current screen, already permission-filtered. */
    suggestions: CopilotSuggestion[];
    /** Follow-ups by record, already permission-filtered. See CopilotFollowUp. */
    followUps: CopilotFollowUp[];
    registry: CopilotRegistry;
    /**
     * The host's widget registry, when it has one.
     *
     * Optional because an assistant is useful in a product with no dashboards,
     * and a `widget` block in a build with no registry renders nothing rather
     * than failing the reply around it.
     */
    widgets?: WidgetRegistry;
    /** Runs a reply's action button. Navigation and copy are handled here. */
    runAction: (action: CopilotAction, messageId: string) => void;
    /**
     * Moves the console to a path, keeping the panel docked. For links in a
     * reply's text — which, unlike a navigate button, do not spend the reply.
     */
    navigateTo: (path: string) => void;
    /**
     * Offers a page's actions to the assistant until the returned function is
     * called. Use `useCopilotActions` rather than this directly.
     */
    offerActions: (owner: symbol, actions: CopilotPageAction[]) => () => void;
    /** Whether a `page` action a reply names can still be run from here. */
    canRunPageAction: (id: string) => boolean;
    /** A command this person may run, by id — what a command card draws its inputs from. */
    command: (id: string) => CopilotCommand | undefined;
    /** Where a command card got to. Keyed by the reply and the card's place in it. */
    commandRun: (key: string) => CopilotCommandRun | undefined;
    /** Runs a command card's command as the person, with the values the card holds. */
    runCommand: (
        key: string,
        messageId: string,
        command: CopilotCommand,
        args: Record<string, unknown>,
    ) => void;
    /** Display name — a white-labelled deployment does not call it ours. */
    assistantName: string;
    /** The name where there is little room. See `CopilotProviderProps.assistantShortName`. */
    assistantShortName: string;
    assistantTagline?: string;
    voice?: CopilotVoiceAdapter;
    /** Whether the transport can list past conversations. Hides the history sidebar when it cannot. */
    hasHistory: boolean;
}

/** How many conversations the history list brings at a time. */
const HISTORY_PAGE = 50;

const Ctx = createContext<CopilotContextValue | null>(null);

export interface CopilotProviderProps {
    children: ReactNode;

    /** How the assistant reaches a server. The one thing a product must supply. */
    transport: CopilotTransport;

    /**
     * Whether the composer offers to attach pictures (and takes pasted ones).
     * Off by default: only a product whose server and model read images should
     * offer to send them. Each turn carries at most four, each a PNG, JPEG, WebP
     * or GIF of at most 5 MB, as the platform's server accepts.
     */
    acceptImages?: boolean;

    /**
     * Something of the product's own beside the composer's model picker: a
     * button to change the key it answers on, say. Small, and the product's to
     * label; drawn whether or not there are models to choose between.
     */
    composerExtra?: ReactNode;

    /**
     * Whether the person chooses how far the assistant may act: Manual (it
     * answers only), Interactive (it offers, they apply) or Auto (what it made is
     * applied as it arrives). Off by default: only a product whose renderers act
     * on `auto` should offer Auto. The mode goes with each turn, and the server
     * tells the model.
     */
    modes?: boolean;

    /**
     * Told about a product block the assistant is still writing, in `auto` mode,
     * each time more of it is written, and `null` once the turn has ended however
     * it ended. For showing what is coming where the product shows it (Canvas
     * draws the diagram on the board as it grows); the finished reply's block is
     * what is applied, through its renderer's `auto`.
     */
    onDraft?: (draft: CopilotDraft | null) => void;

    /**
     * What this deployment calls its assistant.
     *
     * A prop rather than a constant because the console is white-labelled: a
     * bank running this under its own name should not have our product name
     * greeting its staff in the corner of every screen.
     */
    assistantName?: string;
    /**
     * The name where there is little room: the top bar's button and the
     * sidebar's row. The full name is still what a screen reader hears and what
     * the tooltip says. Defaults to our short name, or to `assistantName` when
     * a deployment has set only that.
     */
    assistantShortName?: string;
    assistantTagline?: string;

    // No `attribution` prop, deliberately. A "Powered by <product> · <vendor>"
    // line under the composer was tried and removed: the docked panel is 26rem
    // wide, and every permanent row of chrome comes out of the conversation's
    // room — the one thing in here that is genuinely short.
    //
    // The same call was already made for the console's sidebar footer, for the
    // same reason, and the reasoning holds better here: a fact that does not
    // change and that nobody reads twice does not earn standing space. It still
    // renders where it works — under the form on the sign-in screen, which is
    // what an unauthenticated visitor sees, and in full on About. A placement
    // decision, not a licensing one.

    /** Prompt chips, collected from the module registry by the host. */
    suggestions?: CopilotSuggestion[];

    /** Questions to offer after a reply about a record, from the module registry. */
    followUps?: CopilotFollowUp[];

    /**
     * What the person can do from the assistant, anywhere in the application.
     * Collected from the module registry by the host; filtered here to what this
     * person may do. See CopilotCommand.
     */
    commands?: CopilotCommand[];

    /**
     * Whether a command's result goes back to the assistant as the next turn.
     *
     * On by default, because it is what makes a command a step in a
     * conversation rather than the end of one: the assistant reads what
     * happened and says what comes next, as an agent does after a tool call.
     */
    continueAfterCommands?: boolean;

    /** Current route, so suggestions and context follow the screen. */
    pathname?: string;

    /**
     * What the assistant is told about where it was opened from.
     *
     * A function rather than a value: it is read at send time, so a conversation
     * left open while somebody navigates carries the screen they are on now
     * rather than the one they opened it on.
     */
    context?: () => CopilotContext;

    navigate?: (path: string) => void;

    /** Handles `custom` actions — the ones the platform deliberately knows nothing about. */
    onAction?: (action: string, payload: Record<string, unknown> | undefined) => void;

    /** Registered blocks and surfaces. Built here when the host has none to add. */
    registry?: CopilotRegistry;

    /**
     * The application's widgets, so a reply can show one.
     *
     * Passed in rather than imported, because the registry is filled from the
     * module manifests the *host* loaded — the framework has no way to reach it
     * and should not have one.
     */
    widgets?: WidgetRegistry;

    voice?: CopilotVoiceAdapter;

    /**
     * Where the launcher lives, and what happens when somebody changes it.
     *
     * Controlled rather than internal state, because the choice belongs to the
     * person and therefore to whatever the host persists it in — a preference,
     * localStorage, a setting. The framework renders it and reports a change;
     * it does not decide where it is kept.
     */
    placement?: CopilotPlacement;
    onPlacementChange?: (placement: CopilotPlacement) => void;

    /**
     * Where local history goes when the transport keeps none.
     *
     * Ignored entirely when `transport.listConversations` exists — see
     * CopilotStore for why two copies is worse than one.
     */
    storageKey?: string;
}

export function CopilotProvider({
    children,
    transport,
    assistantName = ASSISTANT_NAME,
    assistantShortName = assistantName === ASSISTANT_NAME ? ASSISTANT_SHORT_NAME : assistantName,
    assistantTagline,
    suggestions = [],
    followUps = [],
    commands = [],
    continueAfterCommands = true,
    pathname,
    context,
    navigate,
    onAction,
    registry: providedRegistry,
    widgets,
    voice,
    placement = 'topbar',
    onPlacementChange,
    storageKey = 'slate-copilot',
    acceptImages = false,
    composerExtra,
    modes: modesOffered = false,
    onDraft,
}: CopilotProviderProps) {
    const permissions = useOptionalPermissions();

    const registry = useMemo(() => providedRegistry ?? createCopilotRegistry(), [providedRegistry]);
    const hasHistory = typeof (transport.listConversationsPage ?? transport.listConversations) === 'function';

    const store = useMemo<CopilotStore>(
        () => (hasHistory ? noCopilotStore : createLocalCopilotStore(storageKey)),
        [hasHistory, storageKey],
    );

    const [panelState, setPanelState] = useState<CopilotPanelState>('closed');
    const [historyOpen, setHistoryOpen] = useState(false);

    // Full conversations for the local case, summaries for the server case. Held
    // as one list either way so the sidebar has one thing to render.
    const [local, setLocal] = useState<CopilotConversation[]>(() => store.read());
    const [remote, setRemote] = useState<CopilotConversationSummary[]>([]);
    const [activeConversationId, setActiveConversationId] = useState<string | undefined>();
    const [messages, setMessages] = useState<CopilotMessage[]>([]);
    const [thinking, setThinking] = useState(false);
    const [lookingUp, setLookingUp] = useState(false);

    const inFlight = useRef<AbortController | null>(null);

    const { t, label } = useUiT();

    // ── What the screen offers ───────────────────────────────────────────────
    //
    // Held in a ref and versioned, rather than in state: pages register on
    // every render that changes what is available, and the list is read at
    // send time — the same reason `context` is a function. The version is only
    // there so a reply's buttons redraw when the page that offered them goes.
    const offered = useRef(new Map<string, { owner: symbol; action: CopilotPageAction }>());
    const [offeredVersion, setOfferedVersion] = useState(0);

    const offerActions = useCallback((owner: symbol, actions: CopilotPageAction[]) => {
        for (const [id, entry] of offered.current) if (entry.owner === owner) offered.current.delete(id);
        for (const action of actions) offered.current.set(action.id, { owner, action });
        setOfferedVersion((v) => v + 1);

        return () => {
            let removed = false;
            for (const [id, entry] of offered.current) {
                if (entry.owner === owner) {
                    offered.current.delete(id);
                    removed = true;
                }
            }
            if (removed) setOfferedVersion((v) => v + 1);
        };
    }, []);

    /** The offered action, if it is still offered and this person may take it. */
    const pageAction = useCallback(
        (id: string): CopilotPageAction | undefined => {
            const action = offered.current.get(id)?.action;
            return action && checkPermission(permissions, action.permission) ? action : undefined;
        },
        [permissions],
    );

    const canRunPageAction = useCallback(
        (id: string) => pageAction(id) !== undefined,
        // `offeredVersion` is what makes a button notice its page has gone.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [pageAction, offeredVersion],
    );

    /** What the turn tells the server this screen can do. */
    const offeredForTurn = useCallback(
        () =>
            [...offered.current.values()]
                .map((entry) => entry.action)
                .filter((action) => checkPermission(permissions, action.permission))
                .map(({ id, label, description, kind }) => ({
                    id,
                    label,
                    // Said, so the assistant does not tell somebody it will
                    // record a payment when all the button does is open the form.
                    description:
                        kind === 'form'
                            ? `${description ? `${description} ` : ''}Opens a form for them to complete.`
                            : description,
                })),
        [permissions],
    );

    // ── What the application can do, from anywhere ───────────────────────────

    const permittedCommands = useMemo(
        () => commands.filter((c) => checkPermission(permissions, c.permission)),
        [commands, permissions],
    );

    const command = useCallback(
        (id: string) => permittedCommands.find((c) => c.id === id),
        [permittedCommands],
    );

    /** What the turn tells the server the person can do. Shapes only — never a handler. */
    const commandsForTurn = useMemo<CopilotCommandSummary[]>(
        () => summariseCommands(permittedCommands),
        [permittedCommands],
    );

    const [commandRuns, setCommandRuns] = useState<Record<string, CopilotCommandRun>>({});
    const commandRun = useCallback((key: string) => commandRuns[key], [commandRuns]);

    // Something the person has asked to run, waiting on their confirmation: a
    // page action always, a command only when it is destructive — for any other
    // command the card the person just read and pressed is the confirmation.
    const [confirming, setConfirming] = useState<
        | { kind: 'page'; action: CopilotPageAction; messageId: string }
        | {
              kind: 'command';
              command: CopilotCommand;
              args: Record<string, unknown>;
              key: string;
              messageId: string;
          }
        | null
    >(null);

    // Local history is written back whenever it changes rather than on each
    // mutation, so no code path can forget to persist.
    useEffect(() => {
        if (!hasHistory) store.write(local);
    }, [hasHistory, local, store]);

    // The server's list, fetched once the panel is first opened rather than on
    // mount: most sessions never open the assistant, and a request per page load
    // for a list nobody looks at is a request per page load.
    const listed = useRef(false);
    useEffect(() => {
        if (panelState === 'closed' || !hasHistory || listed.current) return;
        listed.current = true;
        const first: Promise<{ items: CopilotConversationSummary[]; total: number }> =
            transport.listConversationsPage
                ? transport.listConversationsPage(1, HISTORY_PAGE)
                : transport.listConversations!().then((items) => ({ items, total: items.length }));
        void first
            .then(({ items, total }) => {
                setRemote(items);
                setHistoryLeft(Math.max(0, total - items.length));
            })
            .catch(() => {
                // A history sidebar that cannot load is an empty sidebar, not a
                // broken assistant. The transcript in front of the person is
                // unaffected and asking the next question still works.
                listed.current = false;
            });
    }, [panelState, hasHistory, transport]);

    // How many older conversations the list has not brought yet.
    const [historyLeft, setHistoryLeft] = useState(0);
    const loadingOlder = useRef(false);
    const showOlder = useCallback(async () => {
        if (!transport.listConversationsPage || loadingOlder.current) return;
        loadingOlder.current = true;
        try {
            // The page the next one falls on, counted from what is here: one
            // started or deleted since shifts the pages, so some rows may come
            // twice and are dropped, and none is stepped over.
            const page = Math.floor(remote.length / HISTORY_PAGE) + 1;
            const { items, total } = await transport.listConversationsPage(page, HISTORY_PAGE);
            const have = new Set(remote.map((c) => c.id));
            const fresh = items.filter((c) => !have.has(c.id));
            setRemote((was) => [...was, ...fresh.filter((c) => !was.some((w) => w.id === c.id))]);
            // Nothing new means nothing more, whatever the count says: a button
            // that does nothing when pressed is worse than none.
            setHistoryLeft(fresh.length === 0 ? 0 : Math.max(0, total - remote.length - fresh.length));
        } catch {
            // The button is still there to press again.
        } finally {
            loadingOlder.current = false;
        }
    }, [transport, remote]);

    const conversations = useMemo<CopilotConversationSummary[]>(
        () => (hasHistory ? remote : local.map(({ id, title, updatedAt }) => ({ id, title, updatedAt }))),
        [hasHistory, remote, local],
    );

    // ── The model picker ─────────────────────────────────────────────────────

    // Asked each time the panel opens rather than once: the models depend on
    // the key or connection answering, which can change while the page is open.
    const [modelList, setModelList] = useState<CopilotModelList>({ models: [], default: '' });
    const modelKey = `${storageKey}:model`;
    const [chosenModel, setChosenModel] = useState<string | null>(() => readChoice(modelKey));
    useEffect(() => {
        if (panelState === 'closed' || !transport.listModels) return;
        let current = true;
        void transport
            .listModels()
            .then((list) => {
                if (current)
                    setModelList(list.models.length > 1 ? list : { models: [], default: list.default });
            })
            .catch(() => {
                // no list is no picker: the server's own model still answers
                if (current) setModelList({ models: [], default: '' });
            });
        return () => {
            current = false;
        };
    }, [panelState, transport]);

    const models = modelList.models;
    // a remembered choice the list no longer offers falls back to the default
    const model =
        chosenModel && models.some((m) => m.id === chosenModel)
            ? chosenModel
            : modelList.default || undefined;
    const chooseModel = useCallback(
        (id: string) => {
            setChosenModel(id);
            try {
                window.localStorage.setItem(modelKey, id);
            } catch {
                /* remembered for this page only */
            }
        },
        [modelKey],
    );
    // only a choice the server wouldn't make itself is sent
    const modelForTurn = models.length > 0 && model && model !== modelList.default ? model : undefined;

    // ── The mode ─────────────────────────────────────────────────────────────

    const modeKey = `${storageKey}:mode`;
    const [chosenMode, setChosenMode] = useState<CopilotMode>(() => {
        const stored = readChoice(modeKey);
        return stored === 'manual' || stored === 'auto' ? stored : 'interactive';
    });
    const mode: CopilotMode = modesOffered ? chosenMode : 'interactive';
    const chooseMode = useCallback(
        (next: CopilotMode) => {
            setChosenMode(next);
            try {
                window.localStorage.setItem(modeKey, next);
            } catch {
                /* remembered for this page only */
            }
        },
        [modeKey],
    );
    const modeForTurn = modesOffered ? mode : undefined;
    // read when a draft arrives, so a new callback each render changes nothing
    const onDraftRef = useRef(onDraft);
    onDraftRef.current = onDraft;

    // ── The surface ──────────────────────────────────────────────────────────

    // Which window it opens in, until the person moves it: a floating launcher
    // opens a floating window over the corner it sits in, a sidebar row opens
    // the column beside the page. Once they pop it out or dock it, that choice
    // wins for the rest of the session.
    const [chosenWindow, setChosenWindow] = useState<CopilotWindowMode | null>(null);
    const [dockTarget, setDockTarget] = useState<HTMLElement | null>(null);
    const windowMode: CopilotWindowMode = chosenWindow ?? (placement === 'floating' ? 'floating' : 'docked');

    const open = useCallback(() => setPanelState(windowMode), [windowMode]);
    const close = useCallback(() => {
        setPanelState('closed');
        setHistoryOpen(false);
    }, []);
    const toggle = useCallback(() => {
        setPanelState((s) => (s === 'closed' ? windowMode : 'closed'));
        setHistoryOpen(false);
    }, [windowMode]);
    const expand = useCallback(() => setPanelState('expanded'), []);
    const dock = useCallback(() => {
        setChosenWindow('docked');
        setPanelState('docked');
        setHistoryOpen(false);
    }, []);
    const float = useCallback(() => {
        setChosenWindow('floating');
        setPanelState('floating');
        setHistoryOpen(false);
    }, []);
    const restore = useCallback(() => {
        setPanelState(windowMode);
        setHistoryOpen(false);
    }, [windowMode]);
    const toggleHistory = useCallback(() => setHistoryOpen((v) => !v), []);

    const setPlacement = useCallback(
        (next: CopilotPlacement) => onPlacementChange?.(next),
        [onPlacementChange],
    );

    // ── The conversation ─────────────────────────────────────────────────────

    const startNew = useCallback(() => {
        inFlight.current?.abort();
        setActiveConversationId(undefined);
        setMessages([]);
        setHistoryOpen(false);
    }, []);

    const openConversation = useCallback(
        async (id: string) => {
            inFlight.current?.abort();
            setHistoryOpen(false);

            if (!hasHistory) {
                const found = local.find((c) => c.id === id);
                setActiveConversationId(id);
                setMessages(found?.messages ?? []);
                return;
            }

            setActiveConversationId(id);
            setMessages([]);
            try {
                const conversation = await transport.loadConversation!(id);
                setActiveConversationId(conversation.id);
                setMessages(conversation.messages);
            } catch {
                setMessages([
                    {
                        id: `error_${id}`,
                        role: 'assistant',
                        text: COPILOT_LOAD_FAILED,
                        createdAt: new Date().toISOString(),
                        error: 'load-failed',
                    },
                ]);
            }
        },
        [hasHistory, local, transport],
    );

    const deleteConversation = useCallback(
        async (id: string) => {
            if (hasHistory && transport.deleteConversation) {
                await transport.deleteConversation(id);
                setRemote((list) => list.filter((c) => c.id !== id));
            } else {
                setLocal((list) => list.filter((c) => c.id !== id));
            }

            // Deleting what is on screen leaves a blank conversation rather than
            // switching to somebody else's — the person deleted this one because
            // they were done with it.
            if (id === activeConversationId) startNew();
        },
        [hasHistory, transport, activeConversationId, startNew],
    );

    const cancel = useCallback(() => {
        inFlight.current?.abort();
        inFlight.current = null;
        setThinking(false);
        setLookingUp(false);
    }, []);

    const send = useCallback(
        async (
            text: string,
            payload?: Record<string, unknown>,
            options?: { event?: boolean; images?: CopilotImage[] },
        ) => {
            const trimmed = text.trim();
            if (!trimmed || thinking) return;

            const question: CopilotMessage = {
                id: `local_${Date.now()}_user`,
                role: 'user',
                text: trimmed,
                createdAt: new Date().toISOString(),
                event: options?.event || undefined,
                images: options?.images?.length ? options.images : undefined,
            };

            setMessages((prev) => [...prev, question]);
            setThinking(true);

            const controller = new AbortController();
            inFlight.current = controller;

            // The reply as it is written, on a transport that streams. It is
            // added with its first words and replaced by the finished reply.
            const draftId = `local_${Date.now()}_reply`;
            let drafted = false;
            const onEvent = (event: CopilotStreamEvent) => {
                if (controller.signal.aborted) return;
                if (event.kind === 'tool') {
                    setLookingUp(true);
                    return;
                }
                if (event.kind === 'draft') {
                    drafted = true;
                    onDraftRef.current?.({ renderer: event.renderer, data: event.data });
                    return;
                }
                setLookingUp(false);
                setMessages((prev) =>
                    prev.some((m) => m.id === draftId)
                        ? prev.map((m) => (m.id === draftId ? { ...m, text: m.text + event.text } : m))
                        : [
                              ...prev,
                              {
                                  id: draftId,
                                  role: 'assistant',
                                  text: event.text,
                                  createdAt: new Date().toISOString(),
                                  streaming: true,
                              },
                          ],
                );
            };

            try {
                const input: CopilotSendInput = {
                    conversationId: activeConversationId,
                    text: trimmed,
                    payload,
                    context: withOffered(context?.(), offeredForTurn(), commandsForTurn, deviceTimeZone()),
                    images: options?.images?.length ? options.images : undefined,
                    model: modelForTurn,
                    mode: modeForTurn,
                };
                const turn = transport.stream
                    ? await transport.stream(input, { signal: controller.signal, onEvent })
                    : await transport.send(input, { signal: controller.signal });

                setActiveConversationId(turn.conversationId);
                // Asked in auto mode and answered here, now: its blocks apply themselves.
                const answered =
                    modeForTurn === 'auto' && !turn.message.error
                        ? { ...turn.message, auto: true }
                        : turn.message;
                setMessages((prev) => [...prev.filter((m) => m.id !== draftId), answered]);

                // Keep the sidebar honest without refetching it: a new
                // conversation appears at the top the moment it exists, and an
                // existing one moves up as it is added to.
                const summary: CopilotConversationSummary = {
                    id: turn.conversationId,
                    title: turn.title ?? summarise(trimmed),
                    updatedAt: turn.message.createdAt,
                };

                if (hasHistory) {
                    setRemote((list) => [summary, ...list.filter((c) => c.id !== summary.id)]);
                } else {
                    setLocal((list) => {
                        const existing = list.find((c) => c.id === turn.conversationId);
                        const merged: CopilotConversation = {
                            ...summary,
                            createdAt: existing?.createdAt ?? question.createdAt,
                            messages: [...(existing?.messages ?? []), question, turn.message],
                            // A conversation keeps the title it was given first.
                            // Re-summarising on every turn means the entry in the
                            // sidebar moves under somebody mid-sentence.
                            title: existing?.title ?? summary.title,
                        };
                        return [merged, ...list.filter((c) => c.id !== turn.conversationId)];
                    });
                }
            } catch (error) {
                // An abort is somebody pressing stop, not a failure. Saying "that
                // did not work" to a person who just cancelled is both wrong and
                // slightly rude. What was already written stays, marked as
                // stopped — the server keeps it the same way.
                if (controller.signal.aborted) {
                    setMessages((prev) =>
                        prev.map((m) =>
                            m.id === draftId ? { ...m, streaming: undefined, error: COPILOT_STOPPED } : m,
                        ),
                    );
                    return;
                }

                setMessages((prev) => [
                    ...prev.filter((m) => m.id !== draftId),
                    {
                        id: `local_${Date.now()}_error`,
                        role: 'assistant',
                        text: error instanceof Error && error.message ? error.message : COPILOT_SEND_FAILED,
                        createdAt: new Date().toISOString(),
                        error: 'send-failed',
                    },
                ]);
            } finally {
                if (drafted) onDraftRef.current?.(null);
                if (inFlight.current === controller) inFlight.current = null;
                setThinking(false);
                setLookingUp(false);
            }
        },
        [
            thinking,
            transport,
            activeConversationId,
            context,
            hasHistory,
            offeredForTurn,
            commandsForTurn,
            modelForTurn,
            modeForTurn,
        ],
    );

    const resolveMessage = useCallback((messageId: string) => {
        setMessages((prev) => prev.map((m) => (m.id === messageId ? { ...m, resolved: true } : m)));
    }, []);

    // ── Actions ──────────────────────────────────────────────────────────────

    const runAction = useCallback(
        (action: CopilotAction, messageId: string) => {
            switch (action.type) {
                case 'navigate':
                    resolveMessage(messageId);
                    navigate?.(action.to);
                    // Back to its window, not closed. The person asked the
                    // assistant to take them somewhere; closing it means they
                    // arrive with no way back to the conversation that sent them.
                    restore();
                    break;

                case 'external':
                    window.open(action.href, '_blank', 'noopener,noreferrer');
                    break;

                case 'copy':
                    void navigator.clipboard?.writeText(action.value).catch(() => {});
                    break;

                case 'submit':
                    resolveMessage(messageId);
                    void send(action.prompt, action.payload);
                    break;

                case 'custom':
                    resolveMessage(messageId);
                    onAction?.(action.action, action.payload);
                    break;

                case 'page': {
                    // Asked, every time. The reply only named it; whether it
                    // happens is the person's decision, made looking at what
                    // it will do.
                    const found = pageAction(action.action);
                    if (!found) {
                        say(t('copilot.action.gone', { label: action.label }), 'warning');
                    } else if (found.kind === 'form') {
                        // Opening the page's own form changes nothing; the form
                        // is where they decide, so it is not asked twice.
                        resolveMessage(messageId);
                        void Promise.resolve(found.run()).catch(() => {});
                    } else {
                        setConfirming({ kind: 'page', action: found, messageId });
                    }
                    break;
                }
            }
        },
        // `say` is declared below and only reads state setters.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [navigate, restore, send, onAction, resolveMessage, pageAction, t],
    );

    /**
     * A line in the transcript that the server did not write.
     *
     * Kept to this browser: it records what the person just did from here, and
     * the next turn's screen context already tells the server where things
     * stand. A follow-up chip goes with a success, because "what now?" is the
     * question a finished step raises.
     */
    function say(text: string, tone: 'success' | 'warning' | 'danger', next?: string) {
        setMessages((prev) => [
            ...prev,
            {
                id: `local_${Date.now()}_action`,
                role: 'assistant',
                text,
                createdAt: new Date().toISOString(),
                blocks: [
                    { kind: 'notice', tone, text },
                    ...(next ? [{ kind: 'suggestions' as const, suggestions: [{ label: next }] }] : []),
                ],
            },
        ]);
    }

    // ── Running a command ────────────────────────────────────────────────────

    const executeCommand = useCallback(
        async (key: string, cmd: CopilotCommand, args: Record<string, unknown>) => {
            // The reply is not spent: it may propose more than one thing, and
            // running one of them is not a decision about the others.
            setCommandRuns((runs) => ({ ...runs, [key]: { status: 'running', args } }));

            let said: string;
            let ran: Record<string, unknown>;
            // The line the person reads, so in their language — as the rest of
            // it already is. What the server acts on is `ran`, by id.
            const named = label(cmd.label, cmd.labelKey);

            try {
                const result = (await cmd.run(args)) ?? {};
                setCommandRuns((runs) => ({
                    ...runs,
                    [key]: { status: 'done', args, summary: result.summary, path: result.path },
                }));
                said = t('copilot.command.ran', { label: named, summary: result.summary ?? '' }).trim();
                ran = { command: cmd.id, ok: true, summary: result.summary, path: result.path };
            } catch (error) {
                const reason =
                    error instanceof Error && error.message ? error.message : t('copilot.error.send');
                setCommandRuns((runs) => ({ ...runs, [key]: { status: 'failed', args, error: reason } }));
                said = t('copilot.command.failed', { label: named, reason });
                ran = { command: cmd.id, ok: false, error: reason };
            }

            // Back to the assistant, as the person's next turn: what was run,
            // with what, and how it went. Marked as an event, so the transcript
            // draws a line rather than a bubble the person did not type.
            if (continueAfterCommands) void send(said, { ran: { ...ran, args } }, { event: true });
        },
        // `send` changes with every turn; the latest one is what should be used.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [t, label, continueAfterCommands, send],
    );

    const runCommand = useCallback(
        (key: string, messageId: string, cmd: CopilotCommand, args: Record<string, unknown>) => {
            if (cmd.destructive) setConfirming({ kind: 'command', command: cmd, args, key, messageId });
            else void executeCommand(key, cmd, args);
        },
        [executeCommand],
    );

    const runConfirmed = useCallback(async () => {
        if (!confirming) return;

        if (confirming.kind === 'command') {
            const { key, command: cmd, args } = confirming;
            setConfirming(null);
            await executeCommand(key, cmd, args);
            return;
        }

        const { action, messageId } = confirming;
        setConfirming(null);
        resolveMessage(messageId);

        try {
            await action.run();
            say(t('copilot.action.done', { label: action.label }), 'success', t('copilot.action.whatNext'));
        } catch (error) {
            say(
                t('copilot.action.failed', {
                    label: action.label,
                    reason: error instanceof Error && error.message ? error.message : t('copilot.error.send'),
                }),
                'danger',
            );
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [confirming, resolveMessage, t, executeCommand]);

    const navigateTo = useCallback(
        (path: string) => {
            navigate?.(path);
            dock();
        },
        [navigate, dock],
    );

    // ── Suggestions ──────────────────────────────────────────────────────────

    const visibleSuggestions = useMemo(
        () =>
            suggestions.filter((s) => {
                if (!checkPermission(permissions, s.permission)) return false;
                if (!s.path || !pathname) return !s.path;

                // Descendants included, unlike a tour's `path`: a suggestion is a
                // sentence somebody might want to say, and "show me this
                // application's documents" is as sensible on the detail page as
                // on the list it came from.
                const base = normalizePath(s.path);
                const here = normalizePath(pathname);
                return here === base || here.startsWith(`${base}/`);
            }),
        [suggestions, permissions, pathname],
    );

    const visibleFollowUps = useMemo(
        () => followUps.filter((f) => checkPermission(permissions, f.permission)),
        [followUps, permissions],
    );

    const value = useMemo<CopilotContextValue>(
        () => ({
            panelState,
            open,
            close,
            toggle,
            expand,
            dock,
            float,
            restore,
            windowMode,
            dockTarget,
            setDockTarget,
            historyOpen,
            toggleHistory,
            placement,
            setPlacement,
            conversations,
            olderConversations: hasHistory ? historyLeft : 0,
            showOlderConversations: showOlder,
            activeConversationId,
            messages,
            thinking,
            lookingUp,
            send,
            acceptImages,
            models,
            model,
            chooseModel,
            composerExtra,
            modesOffered,
            mode,
            chooseMode,
            cancel,
            startNew,
            openConversation,
            deleteConversation,
            resolveMessage,
            suggestions: visibleSuggestions,
            followUps: visibleFollowUps,
            registry,
            widgets,
            runAction,
            navigateTo,
            offerActions,
            canRunPageAction,
            command,
            commandRun,
            runCommand,
            assistantName,
            assistantShortName,
            assistantTagline,
            voice,
            hasHistory,
        }),
        [
            panelState,
            open,
            close,
            toggle,
            expand,
            dock,
            float,
            restore,
            windowMode,
            dockTarget,
            setDockTarget,
            historyOpen,
            toggleHistory,
            placement,
            setPlacement,
            conversations,
            historyLeft,
            hasHistory,
            showOlder,
            activeConversationId,
            messages,
            thinking,
            lookingUp,
            send,
            acceptImages,
            models,
            model,
            chooseModel,
            composerExtra,
            modesOffered,
            mode,
            chooseMode,
            cancel,
            startNew,
            openConversation,
            deleteConversation,
            resolveMessage,
            visibleSuggestions,
            visibleFollowUps,
            registry,
            widgets,
            runAction,
            navigateTo,
            offerActions,
            canRunPageAction,
            command,
            commandRun,
            runCommand,
            assistantName,
            assistantShortName,
            assistantTagline,
            voice,
            hasHistory,
        ],
    );

    // A destructive command asks in the person's language: its translated label
    // when its module has one, in the platform's own wording around it.
    const confirmingName =
        confirming?.kind === 'command' ? label(confirming.command.label, confirming.command.labelKey) : '';

    return (
        <Ctx.Provider value={value}>
            {children}

            {/* The framework's own confirmation, so a step the assistant
                suggested asks in the same words and shape as every other
                destructive action in the console. */}
            <ActionConfirmDialog
                action={
                    confirming?.kind === 'page'
                        ? {
                              id: confirming.action.id,
                              label: confirming.action.label,
                              placement: 'toolbar',
                              variant: confirming.action.destructive ? 'destructive' : 'default',
                              confirm: {
                                  title: confirming.action.confirm?.title ?? `${confirming.action.label}?`,
                                  description:
                                      confirming.action.confirm?.description ??
                                      t('copilot.action.confirmHint'),
                                  confirmLabel:
                                      confirming.action.confirm?.confirmLabel ?? confirming.action.label,
                              },
                          }
                        : confirming?.kind === 'command'
                          ? {
                                id: confirming.command.id,
                                label: confirmingName,
                                placement: 'toolbar',
                                variant: 'destructive',
                                confirm: {
                                    title: t('copilot.command.confirmTitle', { label: confirmingName }),
                                    description: t('copilot.command.confirmHint'),
                                    confirmLabel: confirmingName,
                                },
                            }
                          : null
                }
                onCancel={() => setConfirming(null)}
                onConfirm={() => void runConfirmed()}
                // Above the panel it was asked from — see ABOVE_PANEL there.
                layer="z-[70]"
            />
        </Ctx.Provider>
    );
}

export function useCopilot(): CopilotContextValue {
    const ctx = useContext(Ctx);
    if (!ctx) throw new Error('useCopilot must be used within a CopilotProvider');
    return ctx;
}

/**
 * The same, for components that render whether or not the product wired one up.
 *
 * The launcher is the case: a shell wanting an assistant button in its footer
 * should not crash the shell of a product that has no assistant.
 */
export function useOptionalCopilot(): CopilotContextValue | null {
    return useContext(Ctx);
}

/** Where one command card got to. */
export interface CopilotCommandRun {
    status: 'running' | 'done' | 'failed';
    args: Record<string, unknown>;
    summary?: string;
    path?: string;
    error?: string;
}

/** A conversation's name, before a server has offered a better one. */
function summarise(text: string): string {
    const clean = text.replace(/\s+/g, ' ').trim();
    return clean.length <= 48 ? clean : `${clean.slice(0, 47)}…`;
}

/** The model chosen in this browser, or null when there's none (or no storage). */
function readChoice(key: string): string | null {
    if (typeof window === 'undefined') return null;
    try {
        return window.localStorage.getItem(key);
    } catch {
        return null;
    }
}
