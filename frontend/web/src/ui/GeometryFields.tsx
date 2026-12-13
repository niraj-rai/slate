import { useStore } from '../store/store';
import type { XElement } from '../types';
import { isLinear } from '../lib/element';
import { useT } from '../i18n';

// One undo step per field visit, saved on the first real change: focusing a field alone must not add
// an empty step or clear what Redo could bring back. Only one of these panels is shown at a time.
let recorded = false;
const startVisit = () => {
  recorded = false;
};
const recordOnce = () => {
  if (recorded) return;
  useStore.getState().record();
  recorded = true;
};

/**
 * Position, size and rotation as number fields: a way to move, resize and rotate a shape with
 * single clicks (the fields' step arrows) or typing, for people who can't drag (WCAG 2.5.7).
 */
export function GeometryFields({ el }: { el: XElement }) {
  const t = useT();
  if (isLinear(el) || el.type === 'freedraw') return null;
  const s = useStore.getState();
  const update = (patch: Partial<XElement>) => {
    recordOnce();
    s.updateElements([el.id], patch);
  };
  // short: a letter shown, like X and Y, with the full name for screen readers and on hover
  const field = (label: string, value: number, onChange: (v: number) => void, min?: number, short?: string) => (
    <label className="geo-field" title={short ? label : undefined}>
      <span aria-hidden={short ? true : undefined}>{short ?? label}</span>
      <input
        type="number"
        aria-label={short ? label : undefined}
        inputMode="numeric"
        value={Math.round(value)}
        min={min}
        disabled={el.locked}
        onFocus={startVisit}
        onChange={(e) => {
          const v = Number(e.target.value);
          if (e.target.value !== '' && Number.isFinite(v)) onChange(min !== undefined ? Math.max(min, v) : v);
        }}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
    </label>
  );
  const deg = ((((el.angle * 180) / Math.PI) % 360) + 360) % 360;
  const rotate = (d: number) => update({ angle: (d * Math.PI) / 180 });
  return (
    <div className="sp-field wide geo">
      <h4>{t('a11y.positionSize')}</h4>
      {/* X beside Y, W beside H */}
      <div className="geo-fields">
        {field(t('a11y.x'), el.x, (x) => update({ x }))}
        {field(t('a11y.y'), el.y, (y) => update({ y }))}
        {field(t('a11y.width'), el.width, (width) => update({ width }), 4, t('a11y.widthShort'))}
        {field(t('a11y.height'), el.height, (height) => update({ height }), 4, t('a11y.heightShort'))}
      </div>
      <div className="geo-angle">
        {/* the slider turns the shape quickly; the number box beside it takes an exact angle */}
        <input
          type="range"
          aria-label={t('a11y.angle')}
          min={0}
          max={359}
          step={1}
          value={Math.round(deg) % 360}
          disabled={el.locked}
          onFocus={startVisit}
          onPointerDown={startVisit}
          onChange={(e) => rotate(Number(e.target.value))}
        />
        {field(`${t('a11y.angle')} °`, deg, rotate)}
      </div>
    </div>
  );
}
