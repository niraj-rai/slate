import { TEMPLATES } from '../templates/templates';
import type { Profile } from '../types';
import { t, type TKey } from '../i18n';

/** Roles to pick from. The id is what's saved in the profile (the English name, as before), so it never changes. */
export const ROLES: { id: string; labelKey: TKey }[] = [
  { id: 'Software engineer', labelKey: 'onboarding.roleSoftwareEngineer' },
  { id: 'Architect', labelKey: 'onboarding.roleArchitect' },
  { id: 'AI / ML engineer', labelKey: 'onboarding.roleAiEngineer' },
  { id: 'Product manager', labelKey: 'onboarding.roleProductManager' },
  { id: 'Designer', labelKey: 'onboarding.roleDesigner' },
  { id: 'Team lead', labelKey: 'onboarding.roleTeamLead' },
  { id: 'Student / educator', labelKey: 'onboarding.roleStudent' },
  { id: 'Other', labelKey: 'onboarding.roleOther' },
];

/** A saved role in the current language; roles that aren't in the list are shown as saved. */
export function roleLabel(role: string): string {
  const r = ROLES.find((x) => x.id === role);
  return r ? t(r.labelKey) : role;
}

export const USE_CASES: { id: string; labelKey: TKey; templates: string[] }[] = [
  { id: 'architecture', labelKey: 'onboarding.useArchitecture', templates: ['cloud-arch', 'microservices', 'aws'] },
  { id: 'ai', labelKey: 'onboarding.useAi', templates: ['rag', 'tool-agent', 'multi-agent'] },
  { id: 'flow', labelKey: 'onboarding.useFlow', templates: ['flowchart', 'signup-flow', 'state'] },
  { id: 'brainstorm', labelKey: 'onboarding.useBrainstorm', templates: ['brainstorm', 'mindmap', 'retro'] },
  { id: 'planning', labelKey: 'onboarding.usePlanning', templates: ['roadmap', 'journey', 'swot'] },
  { id: 'present', labelKey: 'onboarding.usePresent', templates: ['deck', 'meeting'] },
];

export const AVATAR_COLORS = ['#0e5f73', '#ee7218', '#e0a800', '#d9553a', '#4f8a3a', '#6c5ce7', '#2d7fbf', '#c2255c', '#495057'];

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** Templates suggested for the user's chosen use cases. */
export function recommendedTemplates(profile: Profile | null) {
  const ids = (profile?.useCases.length ? profile.useCases : ['architecture', 'ai'])
    .flatMap((u) => USE_CASES.find((c) => c.id === u)?.templates ?? [])
    .slice(0, 6);
  return ids.map((id) => TEMPLATES.find((t) => t.id === id)).filter((t): t is (typeof TEMPLATES)[number] => !!t);
}
