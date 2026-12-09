import {
    Fragment,
    useCallback,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
    type ReactNode,
    type RefObject,
} from 'react';
import { ChevronDown, PanelLeft, PanelLeftOpen } from 'lucide-react';
import { cn } from '../lib/cn';
import { IconButton } from '../primitives/icon-button';
import { Tooltip, TooltipContent, TooltipTrigger } from '../primitives/tooltip';
import { Can } from '../rbac/Can';
import { getIcon } from '../icons/registry';
import { isNavItemActive } from './navPath';
import type { IconMap, NavItemConfig, RouterAdapter } from './types';
import { SHELL_ANCHORS, anchorProps } from '../walkthroughs/anchors';
import { useUiT } from '../i18n/useUiT';
import { useShellLayout } from './ShellLayout';

export interface SidebarProps {
    navItems: NavItemConfig[];
    /** Custom icon key -> component overrides. Any key not found here falls back to the full lucide-react catalog by name. */
    iconMap?: IconMap;
    router: RouterAdapter;
    collapsed: boolean;
    /** Omit to hide the collapse control — PageShell does on the tablet rail, which cannot expand. */
    onToggleCollapsed?: () => void;
    logo: ReactNode;
    logoCollapsed?: ReactNode;
    /** Nav-styled content rendered above navItems (Search, Notifications, etc.) — app-owned, framework-agnostic. Pass a function to react to collapsed state. */
    topSlot?: ReactNode | ((collapsed: boolean) => ReactNode);
    footer?: ReactNode;
    /**
     * Where the closed menu groups are remembered, per browser. The design
     * system's group headings fold their group (`.grp-h`); which ones a person
     * keeps shut is a property of how they work, so it survives a reload.
     */
    groupsStorageKey?: string;
}

/** The menu groups a person has folded, remembered in this browser. */
function useClosedGroups(storageKey: string | undefined) {
    const [closed, setClosed] = useState<ReadonlySet<string>>(() => {
        if (!storageKey) return new Set();
        try {
            const raw = window.localStorage.getItem(storageKey);
            return new Set(raw ? (JSON.parse(raw) as string[]) : []);
        } catch {
            return new Set();
        }
    });

    useEffect(() => {
        if (!storageKey) return;
        try {
            window.localStorage.setItem(storageKey, JSON.stringify([...closed]));
        } catch {
            // Storage refused: the fold still holds until a reload.
        }
    }, [storageKey, closed]);

    const toggle = useCallback(
        (group: string) =>
            setClosed((prev) => {
                const next = new Set(prev);
                if (next.has(group)) next.delete(group);
                else next.add(group);
                return next;
            }),
        [],
    );

    return [closed, toggle] as const;
}

/** The menu's side padding (`.sb-scroll`: 0 10px), in px. */
const NAV_INSET = 10;

/**
 * How wide the scroller's scrollbar is, in CSS px: 0 with overlay scrollbars
 * (macOS's default), about 11 with classic ones (a mouse plugged in, "always
 * show scrollbars", Windows). The gutter is reserved (`scrollbar-gutter:
 * stable`), so it does not change as the menu starts or stops overflowing;
 * a resize (zoom included) measures it again.
 */
function useScrollbarWidth(ref: RefObject<HTMLElement | null>, enabled: boolean) {
    const [width, setWidth] = useState(0);
    useLayoutEffect(() => {
        const el = ref.current;
        if (!enabled || !el) {
            setWidth(0);
            return;
        }
        const measure = () => setWidth(Math.max(0, el.offsetWidth - el.clientWidth));
        measure();
        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
    }, [ref, enabled]);
    return width;
}

/**
 * Collapsible sidebar. Inside a PageShell it shows from 640 px of shell width
 * (as a rail until 1024 px — see ShellLayout); on its own it keeps the `lg`
 * viewport breakpoint. MobileNav covers the narrow end.
 */
export function Sidebar({
    navItems,
    iconMap,
    router,
    collapsed,
    onToggleCollapsed,
    logo,
    logoCollapsed,
    topSlot,
    footer,
    groupsStorageKey,
}: SidebarProps) {
    const pathname = router.useActivePath();
    const [closedGroups, toggleGroup] = useClosedGroups(groupsStorageKey);
    const { t } = useUiT();
    const { inShell } = useShellLayout();
    const navRef = useRef<HTMLElement>(null);
    const scrollbar = useScrollbarWidth(navRef, !collapsed);

    return (
        <aside
            className={cn(
                /*
                    A stable hook for the deployment's own stylesheet — Money's
                    glass surface mode gives the navigation a thicker film than
                    a card. Purely an anchor: nothing in this package styles it.
                */
                'slate-sidebar',
                /*
                    The design system's sidebar (`.sb`): 248 px on the sidebar
                    token with its own border colour; a 64 px rail when
                    collapsed. Head (product and collapse), the always-there
                    rows (search, home, inbox), the modules in groups, and a
                    pinned foot (help, settings, the account).
                */
                'sticky top-0 z-30 hidden h-screen flex-shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200',
                inShell ? '@min-[40rem]:flex' : 'lg:flex',
                collapsed ? 'w-16' : 'w-62',
            )}
        >
            <div
                className={cn(
                    'flex flex-shrink-0 items-center gap-1.5 overflow-hidden',
                    collapsed ? 'flex-col justify-center px-0 pt-3 pb-1.5' : 'h-14 px-2.5 pt-2.5 pb-1.5',
                )}
            >
                <div className={cn('flex min-w-0 items-center', collapsed ? 'justify-center' : 'flex-1')}>
                    {collapsed ? (logoCollapsed ?? logo) : logo}
                </div>
                {onToggleCollapsed && (
                    <IconButton
                        label={collapsed ? t('sidebar.expand') : t('sidebar.collapse')}
                        variant="ghost"
                        tooltipSide="right"
                        onClick={onToggleCollapsed}
                        className="size-8 shrink-0 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                        {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeft className="size-4" />}
                    </IconButton>
                )}
            </div>

            {/* Outside the scrolling nav, and pinned like the foot is. Search
                and the inbox are not destinations among the modules; a
                deployment with enough modules to scroll was scrolling them off
                the top, which is precisely when somebody reaches for search. */}
            {topSlot && (
                <div className="grid flex-shrink-0 gap-px px-2.5 pt-0.5 pb-1">
                    {typeof topSlot === 'function' ? topSlot(collapsed) : topSlot}
                </div>
            )}

            {/* A framework-owned walkthrough anchor: an app supplies `navItems`,
                not the DOM that renders them. Its rows never shrink: with more
                rows than the window is tall, a flex column squeezed every row
                below its 32 px instead of scrolling. It scrolls only down
                (`overflow-y: auto` makes x auto too).

                A classic scrollbar takes its width out of the menu, on the
                right only, so the rows stopped being in line with the search
                and the foot above and below them:
                - On the 64 px rail it left 32 px for 40 px squares, which
                  then sat 1.5 px left of the rail's centre (the logo, search
                  and avatar are on it), and the group rules 10 px from the
                  left and 13 from the right. The rail draws no scrollbar: it
                  still scrolls by wheel, trackpad, touch and keyboard focus.
                - Open, the scrollbar sits in the right padding instead of
                  inside it, so a row's right edge is where the foot's is. */}
            <nav
                ref={navRef}
                {...anchorProps(SHELL_ANCHORS.nav)}
                data-scrollbar={collapsed ? 'hidden' : scrollbar ? 'gutter' : 'overlay'}
                className={cn(
                    'relative flex min-h-0 flex-1 flex-col gap-px overflow-x-hidden overflow-y-auto pb-2.5 [&>*]:shrink-0',
                    collapsed
                        ? 'px-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
                        : 'pl-2.5 [scrollbar-gutter:stable] [scrollbar-width:thin]',
                )}
                style={collapsed ? undefined : { paddingRight: Math.max(0, NAV_INSET - scrollbar) }}
            >
                {navItems.map((item, index) => (
                    <Fragment key={item.id}>
                        {/* The heading is drawn by the first item of a run
                            rather than by wrapping the run, because items are
                            permission-filtered individually: a group whose
                            every item is hidden must not leave its heading
                            behind. `Can` renders nothing, so it goes too. */}
                        {item.group && item.group !== navItems[index - 1]?.group && (
                            <Can permission={item.permission}>
                                <NavGroupHeading
                                    label={item.group}
                                    collapsed={collapsed}
                                    open={!closedGroups.has(item.group)}
                                    onToggle={() => toggleGroup(item.group!)}
                                />
                            </Can>
                        )}

                        {/* A folded group hides its rows — except the page you
                            are on, so folding never loses your place. The rail
                            has no headings to unfold with, so it shows all. */}
                        {(collapsed ||
                            !item.group ||
                            !closedGroups.has(item.group) ||
                            isNavItemActive(pathname, item, navItems)) && (
                            <Can permission={item.permission}>
                                <SidebarNavLink
                                    item={item}
                                    iconMap={iconMap}
                                    router={router}
                                    active={isNavItemActive(pathname, item, navItems)}
                                    collapsed={collapsed}
                                />
                            </Can>
                        )}
                    </Fragment>
                ))}
            </nav>

            {footer && (
                <div className="grid flex-shrink-0 gap-px px-2.5 pb-2.5">
                    {/* The rule over the foot is drawn like the group rules,
                        not as a full-width border: a border ran into the
                        rail's right edge and stopped short of nothing on the
                        left, the one rule on the rail that was not centred.
                        On the rail it is the 40 px of a row; open, it spans
                        the rows' width. */}
                    <div
                        aria-hidden
                        data-sidebar-rule="foot"
                        className={cn('mb-1.5 h-px bg-sidebar-border', collapsed ? 'mx-auto w-10' : 'w-full')}
                    />
                    {footer}
                </div>
            )}
        </aside>
    );
}

/**
 * The words over a run of related nav items — uppercase caption, as the design
 * system draws `.grp-h`. A rule instead on the rail: there is no room for words
 * at 64 px, and the boundary is the part worth keeping.
 */
/**
 * A group's heading, which folds it (`.grp-h`): caption caps, the chevron
 * shown on hover and turned while the group is shut.
 */
function NavGroupHeading({
    label,
    collapsed,
    open,
    onToggle,
}: {
    label: string;
    collapsed: boolean;
    open: boolean;
    onToggle: () => void;
}) {
    if (collapsed)
        return (
            <div
                aria-hidden
                data-sidebar-rule="group"
                className="mx-auto mt-2 mb-1 h-px w-10 bg-sidebar-border"
            />
        );

    return (
        <button
            type="button"
            aria-expanded={open}
            onClick={onToggle}
            className="group/grp mt-4 flex w-full items-center justify-between rounded-sm border-0 bg-transparent px-2 pt-0.5 pb-1 text-caption font-semibold tracking-[0.07em] text-muted-foreground uppercase"
        >
            <span>{label}</span>
            <ChevronDown
                aria-hidden
                className={cn(
                    'size-3.5 transition-[opacity,transform] duration-200',
                    open
                        ? 'opacity-0 group-hover/grp:opacity-100 group-focus-visible/grp:opacity-100'
                        : '-rotate-90 opacity-100',
                )}
            />
        </button>
    );
}

/**
 * The classes every sidebar row shares, links and buttons alike (`.nav-i`):
 * 32 px tall, the sidebar foreground at 80 %, the accent on hover, and the
 * sidebar accent with a heavier weight for the current page. 40 px squares on
 * the rail.
 */
export function sidebarRowClass(active: boolean, collapsed: boolean) {
    return cn(
        'group/nav relative flex items-center rounded-lg text-body-sm transition-colors',
        'text-[color-mix(in_oklch,var(--sidebar-foreground)_80%,transparent)] hover:bg-accent hover:text-sidebar-foreground',
        collapsed ? 'mx-auto size-10 justify-center' : 'h-8 w-full gap-2.5 px-2',
        active &&
            'bg-sidebar-accent font-[580] text-sidebar-accent-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
    );
}

/** A count beside a row's label (`.nav-i .count`). */
export function SidebarCount({ value, active }: { value: string | number; active?: boolean }) {
    return (
        <span
            className={cn(
                'ml-auto rounded-full px-1.5 text-caption leading-[18px] font-[560] tabular-nums',
                active ? 'bg-sidebar/75 text-sidebar-accent-foreground' : 'bg-muted text-muted-foreground',
            )}
        >
            {value}
        </span>
    );
}

function SidebarNavLink({
    item,
    iconMap,
    router,
    active,
    collapsed,
}: {
    item: NavItemConfig;
    iconMap?: IconMap;
    router: RouterAdapter;
    active: boolean;
    collapsed: boolean;
}) {
    const Icon = getIcon(item.icon, iconMap);
    const { Link } = router;

    const link = (
        <Link
            to={item.path}
            data-sidebar-active={active ? 'true' : undefined}
            aria-current={active ? 'page' : undefined}
            // Collapsed there is no text in the link, and a tooltip is not a
            // name, so the label (and any count) has to be said here.
            aria-label={
                collapsed ? (item.badge != null ? `${item.label}, ${item.badge}` : item.label) : undefined
            }
            className={sidebarRowClass(active, collapsed)}
        >
            {Icon && <Icon className="size-4 shrink-0" />}
            {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
            {/* On the rail a count is a dot: there is no room for the number,
                and the link's name above carries it for a screen reader. */}
            {collapsed && item.badge != null && (
                <span
                    aria-hidden
                    className="absolute top-[7px] right-[7px] size-[7px] rounded-full bg-primary shadow-[0_0_0_2px_var(--sidebar)]"
                />
            )}
            {!collapsed && item.badge != null && <SidebarCount value={item.badge} active={active} />}
            {!collapsed && item.badge == null && item.shortcut && (
                <span className="font-mono text-[10px] text-muted-foreground opacity-0 transition-opacity group-hover/nav:opacity-90">
                    G {item.shortcut}
                </span>
            )}
        </Link>
    );

    if (!collapsed) return link;

    return (
        <Tooltip>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right">{item.label}</TooltipContent>
        </Tooltip>
    );
}
