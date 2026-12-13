import { describe, expect, it } from 'vitest';
import { TIPS, TIP_TOPICS, tipOfTheDay } from './tips';
import en from '../i18n/en';

const english = en as Record<string, string>;

describe('tips', () => {
  it('have text, a listed topic, and every topic has tips', () => {
    for (const tip of TIPS) {
      expect(english[tip.title], tip.title).toBeTruthy();
      expect(english[tip.desc], tip.desc).toBeTruthy();
      expect(TIP_TOPICS.map((x) => x.id)).toContain(tip.topic);
      // every placeholder in the description is filled
      for (const [, name] of english[tip.desc].matchAll(/\{(\w+)\}/g)) expect(tip.vars?.[name], `${tip.desc} {${name}}`).toBeDefined();
    }
    for (const topic of TIP_TOPICS) expect(TIPS.some((x) => x.topic === topic.id), topic.id).toBe(true);
  });

  it('picks the same tip all day and another the next day', () => {
    const morning = tipOfTheDay(new Date(2026, 4, 3, 8));
    expect(tipOfTheDay(new Date(2026, 4, 3, 23))).toBe(morning);
    expect(tipOfTheDay(new Date(2026, 4, 4, 8))).toBe((morning + 1) % TIPS.length);
    expect(morning).toBeGreaterThanOrEqual(0);
    expect(morning).toBeLessThan(TIPS.length);
  });
});
