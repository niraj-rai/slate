import { LASER_OPACITY, laserColor, strokeOpacity, type LaserPrefs, type LaserStroke } from '../lib/laser';

/** A laser trail in world coordinates: one line per stroke, and a dot for a tap when strokes stay. */
export function LaserStrokes({ trail, prefs, zoom, now, owner }: { trail: LaserStroke[]; prefs: LaserPrefs; zoom: number; now: number; owner?: number }) {
  if (!trail.length) return null;
  const color = laserColor(prefs.color);
  const w = 4 / zoom;
  return (
    <g className="laser-trail" data-testid="laser-trail" data-owner={owner ?? 'self'} data-color={color} pointerEvents="none">
      {trail.map((s, i) => {
        const opacity = LASER_OPACITY * strokeOpacity(s, now, prefs.duration);
        if (!s.points.length || opacity <= 0) return null;
        if (s.points.length === 1) {
          // the short trail chases the pointer, so a tap leaves nothing (as it always has)
          if (prefs.duration === 'short') return null;
          const [x, y] = s.points[0].p;
          return <circle key={i} cx={x} cy={y} r={w / 2} fill={color} opacity={opacity} />;
        }
        return (
          <polyline
            key={i}
            points={s.points.map((l) => l.p.join(',')).join(' ')}
            fill="none"
            stroke={color}
            strokeWidth={w}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={opacity}
          />
        );
      })}
    </g>
  );
}
