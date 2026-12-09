import { describe, expect, it } from 'vitest';
import { lintCode, type Problem } from './lint';
import { isMermaid } from './mermaid-detect';
import { SAMPLE_CODE } from './samples';

/** Applies a problem's first fix. */
const fix = (code: string, p: Problem, n = 0) => {
  let out = code;
  for (const c of [...p.fixes[n].changes].sort((a, b) => b.from - a.from)) out = out.slice(0, c.from) + c.insert + out.slice(c.to);
  return out;
};
const only = (code: string) => {
  const ps = lintCode(code, { iconExists: (n) => ['server', 'database', 'docker'].includes(n), suggestIcons: (n) => (n.startsWith('serv') ? ['server'] : []) });
  expect(ps).toHaveLength(1);
  return ps[0];
};

describe('lintCode', () => {
  it.each(Object.entries(SAMPLE_CODE).filter(([, c]) => !isMermaid(c)))('finds nothing wrong in the %s sample', (_, code) => {
    expect(lintCode(code)).toEqual([]);
  });

  it('points at a misspelled property and fixes it', () => {
    const code = 'API [colr: blue]';
    const p = only(code);
    expect(code.slice(p.from, p.to)).toBe('colr');
    expect(fix(code, p)).toBe('API [color: blue]');
  });

  it('knows common other words for properties', () => {
    expect(fix('API [colour: blue]', only('API [colour: blue]'))).toBe('API [color: blue]');
  });

  it('checks colours, shapes and icons', () => {
    expect(fix('A [color: bleu]', only('A [color: bleu]'))).toBe('A [color: blue]');
    expect(lintCode('A [color: #12ab9f]')).toEqual([]);
    expect(fix('A [shape: cilinder]', only('A [shape: cilinder]'))).toBe('A [shape: cylinder]');
    const p = only('A [icon: servr]');
    expect(p.message).toContain('servr');
    expect(fix('A [icon: servr]', p)).toBe('A [icon: server]');
  });

  it('adds a missing colon, bracket or quote', () => {
    expect(fix('A [icon server]', only('A [icon server]'))).toBe('A [icon: server]');
    expect(fix('A [icon: server', only('A [icon: server'))).toBe('A [icon: server]');
    expect(fix('A [label: "hi]', only('A [label: "hi]'))).toBe('A [label: "hi]"');
  });

  it('spots arrows the parser would read as part of a name', () => {
    const p = only('A -> B');
    expect(p.fixes.map((f) => f.label)).toEqual(['Change to “>”', 'Change to “-->”']);
    expect(fix('A -> B', p)).toBe('A > B');
    expect(fix('Web>API', only('Web>API'))).toBe('Web > API');
  });

  it('catches two spellings of the same box', () => {
    const code = 'Database [icon: database]\nAPI\nAPI > Databse';
    const p = only(code);
    expect(p.line).toBe(3);
    expect(fix(code, p)).toBe('Database [icon: database]\nAPI\nAPI > Database');
  });

  it('moves properties out of an arrow line', () => {
    const code = '  API > DB [icon: database]';
    expect(fix(code, only(code))).toBe('  DB [icon: database]\n  API > DB');
  });

  it('explains braces, directions, settings and typos in keywords', () => {
    expect(fix('group A {\n  B\n', only('group A {\n  B\n'))).toBe('group A {\n  B\n}\n');
    expect(fix('A\n}\nB', only('A\n}\nB'))).toBe('A\nB');
    expect(fix('direction dwn', only('direction dwn'))).toBe('direction down');
    expect(fix('style skech', only('style skech'))).toBe('style sketch');
    expect(fix('tittle Shop', only('tittle Shop'))).toBe('title Shop');
    expect(fix('flowchrt\nA > B', only('flowchrt\nA > B'))).toBe('flowchart\nA > B');
  });

  it('suggests the right table in an ERD', () => {
    const code = 'erd\nusers {\n  id uuid pk\n}\norders {\n  user_id uuid\n}\nuser.id < orders.user_id';
    const p = only(code);
    expect(fix(code, p)).toContain('users.id < orders.user_id');
  });

  it('allows only colour on arrows', () => {
    expect(fix('A > B: hi [colr: red]', only('A > B: hi [colr: red]'))).toBe('A > B: hi [color: red]');
    expect(lintCode('A > B: hi [color: red]')).toEqual([]);
  });
});
