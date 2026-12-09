/**
 * Live-session interface: the Share dialog section, the people in the top bar, and other people's
 * cursors and selections on the canvas.
 */
import { useEffect, useState } from 'react';
import { Copy, Eye, Radio, Users } from 'lucide-react';
import { useStore } from '../store/store';
import { useT } from '../i18n';
import { roomLink } from '../collab/crypto';
import { liveAvailable, useLive, type LiveStatus, type Participant } from '../collab/state';
import { followPerson, startLiveSession, stopLiveSession } from '../collab/controller';
import { getElementBounds } from '../lib/geometry';
import { trailAnimating } from '../lib/laser';
import { LaserStrokes } from '../canvas/LaserStrokes';
import { pruneRemoteLasers, useLaserClock, useRemoteLasers } from '../canvas/laserTrail';
import { Avatar } from './Onboarding';
import { LoadingRegion, Skeleton } from './Skeleton';

const STATUS_KEY = {
  connecting: 'live.statusConnecting',
  live: 'live.statusLive',
  offline: 'live.statusOffline',
  unavailable: 'live.statusUnavailable',
} as const;

/** The "Edit together, live" part of the Share dialog. */
export function LiveShareSection() {
  const t = useT();
  const status = useLive((s) => s.status);
  const room = useLive((s) => s.room);
  const liveBoard = useLive((s) => s.boardId);
  const boardId = useStore((s) => s.boardId);
  const toast = useStore((s) => s.toast);
  const people = useLive((s) => s.people);
  const [starting, setStarting] = useState(false);
  const active = status !== 'off' && room && liveBoard === boardId;
  const canEdit = !!room?.write;

  if (!liveAvailable())
    return (
      <section className="share-section">
        <div className="share-head">
          <Users size={18} />
          <div>
            <strong>{t('share.liveHeading')}</strong>
            <p className="hint" style={{ margin: 0 }}>
              {t('share.liveNotConfigured')}
            </p>
          </div>
        </div>
      </section>
    );

  const copy = async (link: string, done: string) => {
    try {
      await navigator.clipboard.writeText(link);
      toast(done);
    } catch {
      toast(t('share.copyFailed'), 'error');
    }
  };

  return (
    <section className="share-section live-share">
      <div className="share-head">
        <Users size={18} />
        <div>
          <strong>{t('share.liveHeading')}</strong>
          <p className="hint" style={{ margin: 0 }}>
            {!active ? t('share.liveIntro') : canEdit ? t('share.liveLinkHint') : t('share.liveViewerHint')}
          </p>
        </div>
      </div>
      {active ? (
        <>
          {canEdit && (
            <LiveLink label={t('share.liveEditLink')} link={roomLink(room)} copyLabel={t('share.liveCopy')} onCopy={(l) => copy(l, t('share.liveCopied'))} primary />
          )}
          <LiveLink
            label={t('share.liveViewLink')}
            hint={canEdit ? t('share.liveViewHint') : undefined}
            link={roomLink(room, true)}
            copyLabel={t('share.liveCopyView')}
            onCopy={(l) => copy(l, t('share.liveViewCopied'))}
            primary={!canEdit}
          />
          <div className="row wrap live-share-foot">
            <LiveStatusText status={status} count={people.length} />
            <button
              className="pill"
              onClick={() => {
                if (confirm(t('share.liveStopConfirm'))) void stopLiveSession();
              }}
            >
              {t('share.liveStop')}
            </button>
          </div>
        </>
      ) : (
        <div>
          <button
            className="pill primary"
            disabled={starting || !boardId}
            onClick={async () => {
              setStarting(true);
              try {
                await startLiveSession();
              } finally {
                setStarting(false);
              }
            }}
          >
            <Radio size={14} /> {starting ? t('share.liveStarting') : t('share.liveStart')}
          </button>
        </div>
      )}
    </section>
  );
}

/** One link to the session, with a label and a copy button. */
function LiveLink({ label, hint, link, copyLabel, onCopy, primary }: { label: string; hint?: string; link: string; copyLabel: string; onCopy: (link: string) => void; primary?: boolean }) {
  return (
    <div className="live-link">
      <span className="live-link-label">{label}</span>
      <div className="share-link">
        <input readOnly value={link} aria-label={label} onFocus={(e) => e.target.select()} />
        <button className={`pill${primary ? ' primary' : ''}`} onClick={() => onCopy(link)}>
          <Copy size={14} /> {copyLabel}
        </button>
      </div>
      {hint && (
        <p className="hint" style={{ margin: 0 }}>
          {hint}
        </p>
      )}
    </div>
  );
}

function LiveStatusText({ status, count }: { status: LiveStatus; count: number }) {
  const t = useT();
  if (status === 'off') return null;
  const text = status === 'live' ? (count > 1 ? t('live.people', { count }) : t('live.alone')) : t(STATUS_KEY[status]);
  return (
    <span className={`hint live-status-text ${status}`} role="status" style={{ margin: 0 }}>
      <span className={`live-dot ${status}`} aria-hidden /> {text}
    </span>
  );
}

/**
 * The people in the session, next to the profile button. The status dot opens the Share dialog;
 * each avatar follows that person's view (click again, pan, or press Esc to stop).
 */
export function LivePeople() {
  const t = useT();
  const status = useLive((s) => s.status);
  const people = useLive((s) => s.people);
  const following = useLive((s) => s.following);
  const boardId = useStore((s) => s.boardId);
  const liveBoard = useLive((s) => s.boardId);
  const set = useStore((s) => s.set);
  const viewOnly = useStore((s) => s.viewOnly);
  if (status === 'off' || liveBoard !== boardId) return null;
  const others = people.filter((p) => !p.self);
  const shown = others.slice(0, 4);
  const more = others.length - shown.length;
  const statusText = status === 'live' ? (people.length > 1 ? t('live.people', { count: people.length }) : t('live.alone')) : t(STATUS_KEY[status]);
  const names = people.map((p) => (p.self ? t('live.you', { name: p.name }) : p.name)).join(', ');
  return (
    <div className="island live-people" role="group" aria-label={statusText}>
      <button className="live-status-btn" onClick={() => set({ shareOpen: true })} title={`${statusText}\n${names}`} aria-label={`${statusText}: ${names}`}>
        <span className={`live-dot ${status}`} aria-hidden />
        {!shown.length && status !== 'connecting' && <Users size={16} aria-hidden />}
      </button>
      {!shown.length && status === 'connecting' && (
        // joining: who's here arrives with the catch-up, so hold the first avatar's place
        <LoadingRegion as="span" className="live-avatar live-people-loading" busy label={t('loading.liveSession')}>
          <Skeleton width={24} height={24} radius="50%" />
        </LoadingRegion>
      )}
      {shown.map((p) => {
        const on = following === p.clientId;
        const label = on ? t('live.stopFollowing', { name: p.name }) : t('live.follow', { name: p.name });
        return (
          <button
            key={p.clientId}
            className={`live-avatar${on ? ' following' : ''}`}
            style={{ '--person': p.color } as React.CSSProperties}
            onClick={() => followPerson(on ? null : p.clientId)}
            disabled={!p.view}
            title={label}
            aria-label={label}
            aria-pressed={on}
          >
            <Avatar profile={{ name: p.name, avatarColor: p.color }} size={24} />
          </button>
        );
      })}
      {more > 0 && <span className="live-more">+{more}</span>}
      {viewOnly && (
        <span className="live-view-only" title={t('live.viewOnlyBlocked')}>
          <Eye size={14} aria-hidden /> {t('live.viewOnly')}
        </span>
      )}
    </div>
  );
}

/** While following someone: a frame in their colour, with their name and a way to stop. */
export function FollowFrame() {
  const t = useT();
  const following = useLive((s) => s.following);
  const person = useLive((s) => s.people.find((p) => p.clientId === s.following));
  if (following === null || !person) return null;
  return (
    <div className="follow-frame" style={{ '--person': person.color } as React.CSSProperties}>
      <div className="follow-tag" role="status">
        {t('live.following', { name: person.name })}
        <button onClick={() => followPerson(null)}>{t('live.stop')}</button>
      </div>
    </div>
  );
}

/** Other people's cursors, selections and what they are editing, drawn in world coordinates. */
export function LiveOverlay({ zoom }: { zoom: number }) {
  const t = useT();
  const people = useLive((s) => s.people);
  const elements = useStore((s) => s.elements);
  const boardId = useStore((s) => s.boardId);
  const liveBoard = useLive((s) => s.boardId);
  if (liveBoard !== boardId) return null;
  const others = people.filter((p) => !p.self);
  if (!others.length) return null;
  const byId = new Map(elements.map((e) => [e.id, e]));
  const k = 1 / zoom;
  return (
    <g className="live-overlay" pointerEvents="none">
      {others.map((p) => (
        <RemoteSelection key={`s-${p.clientId}`} person={p} byId={byId} k={k} editingLabel={p.editing ? t('live.editing', { name: p.name }) : null} />
      ))}
      {others.map((p) =>
        p.cursor ? (
          <g key={`c-${p.clientId}`} transform={`translate(${p.cursor[0]} ${p.cursor[1]}) scale(${k})`} className="live-cursor">
            <path d="M0 0 L0 16 L4.5 12 L7.5 19 L10 18 L7 11 L13 11 Z" fill={p.color} stroke="#fff" strokeWidth={1.2} strokeLinejoin="round" />
            <NameTag x={12} y={20} color={p.color} text={p.name} />
          </g>
        ) : null,
      )}
    </g>
  );
}

/**
 * The others' laser trails, in their colours, also while presenting. Each screen times the points as they arrive and fades
 * them itself, so a trail fades smoothly although presence comes only ten times a second.
 */
export function LiveLasers({ zoom }: { zoom: number }) {
  const lasers = useRemoteLasers((s) => s.lasers);
  const boardId = useStore((s) => s.boardId);
  const liveBoard = useLive((s) => s.boardId);
  const now = useLaserClock([...lasers.values()].some((l) => trailAnimating(l.trail, l.duration)));
  useEffect(pruneRemoteLasers, [now]);
  if (liveBoard !== boardId || !lasers.size) return null;
  return (
    <>
      {[...lasers.entries()].map(([id, l]) => (
        <LaserStrokes key={`l-${id}`} owner={id} trail={l.trail} prefs={{ color: l.color, duration: l.duration }} zoom={zoom} now={now} />
      ))}
    </>
  );
}

function RemoteSelection({ person, byId, k, editingLabel }: { person: Participant; byId: Map<string, ReturnType<typeof useStore.getState>['elements'][number]>; k: number; editingLabel: string | null }) {
  const ids = new Set(person.selection);
  if (person.editing) ids.add(person.editing);
  const items: React.ReactNode[] = [];
  const pad = 5 * k;
  for (const id of ids) {
    const el = byId.get(id);
    if (!el) continue;
    const b = getElementBounds(el);
    items.push(
      <rect
        key={id}
        x={b.minX - pad}
        y={b.minY - pad}
        width={b.maxX - b.minX + pad * 2}
        height={b.maxY - b.minY + pad * 2}
        fill="none"
        stroke={person.color}
        strokeWidth={2 * k}
        strokeDasharray={id === person.editing ? undefined : `${5 * k} ${3 * k}`}
        rx={4 * k}
      />,
    );
    if (id === person.editing && editingLabel)
      items.push(
        <g key={`${id}-tag`} transform={`translate(${b.minX - pad} ${b.minY - pad}) scale(${k})`}>
          <NameTag x={0} y={-22} color={person.color} text={editingLabel} />
        </g>,
      );
  }
  return items.length ? <g>{items}</g> : null;
}

/** A small coloured label; text is plain (never markup) and already limited to 40 characters. */
function NameTag({ x, y, color, text }: { x: number; y: number; color: string; text: string }) {
  const w = Math.min(260, 12 + text.length * 7);
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={w} height={20} rx={6} fill={color} />
      <text x={6} y={14} fontSize={12} fill="#fff" fontFamily="Inter, system-ui, sans-serif" fontWeight={600}>
        {text}
      </text>
    </g>
  );
}
