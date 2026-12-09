import type { BrandConfig } from '../tokens/types';
import { antiqueGoldBrand } from '../tokens/brands/antique-gold';
import { cobaltBlueBrand } from '../tokens/brands/cobalt-blue';
import { deepPetrolBrand } from '../tokens/brands/deep-petrol';
import { electricLimeBrand } from '../tokens/brands/electric-lime';
import { violetEmberBrand } from '../tokens/brands/violet-ember';

/**
 * The themes a person holds, as the platform resolved them.
 *
 * A theme is an entitlement, not a preference: the platform decides which
 * brands someone may use and the person chooses only among those. Pass the
 * three fields straight to ThemeProvider (`brand`, `allowedBrands`,
 * `brandLocked`).
 */
export interface ThemeEntitlements {
    /** The brand a person opens in before they have chosen. */
    defaultBrand: BrandConfig;
    /** Every brand they may switch to, `defaultBrand` included. */
    brands: readonly BrandConfig[];
    /** An admin assigned the theme; the person cannot change it. */
    locked: boolean;
}

/**
 * The brands a tenant admin offers in Lending, Wealth and AI. Electric Lime is
 * Money's signature and is never in this set.
 */
export const CONSOLE_BRANDS: readonly BrandConfig[] = [
    cobaltBlueBrand,
    violetEmberBrand,
    antiqueGoldBrand,
    deepPetrolBrand,
];

export type MoneyMembership =
    /** Signed up to Money on their own. */
    | { kind: 'direct' }
    /** Added as a client by a firm on a sister app; `brand` is the firm's. */
    | { kind: 'wealth-client'; brand?: BrandConfig }
    /** A partner deployment or programme; the platform admin assigns the theme. */
    | { kind: 'assigned'; brand: BrandConfig };

/**
 * a sister app's theme policy.
 *
 * - A direct member gets Electric Lime and no choice.
 * - A member invited by a Wealth firm opens in the firm's brand (Antique Gold
 *   unless the firm says otherwise) and can switch to Electric Lime and back.
 * - A member assigned a theme by a platform admin gets that theme, locked.
 */
export function resolveMoneyThemeEntitlements(membership: MoneyMembership): ThemeEntitlements {
    switch (membership.kind) {
        case 'wealth-client': {
            const firm = membership.brand ?? antiqueGoldBrand;
            const brands = firm.id === electricLimeBrand.id ? [electricLimeBrand] : [firm, electricLimeBrand];
            return { defaultBrand: firm, brands, locked: false };
        }
        case 'assigned':
            return { defaultBrand: membership.brand, brands: [membership.brand], locked: true };
        case 'direct':
        default:
            return { defaultBrand: electricLimeBrand, brands: [electricLimeBrand], locked: false };
    }
}

/**
 * Which brand to show, given what was stored and what is allowed.
 *
 * A stored id only counts while it is still allowed and the theme is not
 * locked; anything else falls back to the default, so revoking an entitlement
 * quietly moves the person back to the brand they now hold.
 */
export function pickAllowedBrand(
    defaultBrand: BrandConfig,
    allowed: readonly BrandConfig[],
    storedId: string | null,
    locked: boolean,
): BrandConfig {
    if (!locked && storedId) {
        const stored = allowed.find((b) => b.id === storedId);
        if (stored) return stored;
    }
    if (allowed.length === 0 || allowed.some((b) => b.id === defaultBrand.id)) return defaultBrand;
    return allowed[0]!;
}
