import { formatHex, formatCss, converter, parse } from 'culori';

const toOklch = converter('oklch');

/** Converts a hex color (from e.g. `<input type="color">`) to the oklch() string format the token system stores. */
export function hexToOklch(hex: string): string {
    const parsed = parse(hex);
    if (!parsed) return hex;
    const oklch = toOklch(parsed);
    return formatCss(oklch);
}

/** Converts a stored oklch()/any CSS color string to a hex string suitable for `<input type="color">`. */
export function colorToHex(color: string): string {
    const parsed = parse(color);
    if (!parsed) return '#000000';
    return formatHex(parsed) ?? '#000000';
}
