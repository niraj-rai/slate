import { describe, expect, it } from 'vitest';
import { allows, leadingRole, Permissions } from './permissions';
import type { SignedInUser } from './session';

const person = (roles: string[], permissions?: string[]): SignedInUser => ({ id: 'u1', email: 'a@example.test', firstName: 'A', lastName: 'B', roles, mfaEnabled: false, permissions });

describe('permissions', () => {
  it('allows everything signed out: boards in this browser are the person’s own', () => {
    expect(allows(null, Permissions.createBoards)).toBe(true);
  });

  it('allows while the server hasn’t said yet (it checks every request anyway)', () => {
    expect(allows(person(['canvas.viewer']), Permissions.createBoards)).toBe(true);
  });

  it('follows what the server resolved from the person’s roles', () => {
    const viewer = person(['canvas.viewer'], ['canvas.boards.view', 'canvas.boards.export']);
    expect(allows(viewer, Permissions.viewBoards)).toBe(true);
    expect(allows(viewer, Permissions.createBoards)).toBe(false);
    expect(allows(viewer, Permissions.deleteBoards)).toBe(false);
  });

  it('adds what a role given in the workspace allows there', () => {
    const guest = person(['canvas.guest'], []);
    expect(allows(guest, Permissions.editBoards)).toBe(false);
    expect(allows(guest, Permissions.editBoards, ['canvas.boards.view', 'canvas.boards.edit'])).toBe(true);
    expect(allows(guest, Permissions.deleteBoards, ['canvas.boards.view', 'canvas.boards.edit'])).toBe(false);
  });

  it('names the most senior Canvas role, and none for a plain member', () => {
    expect(leadingRole(person(['canvas.member']))).toBeNull();
    expect(leadingRole(person(['canvas.viewer', 'canvas.administrator']))).toBe('canvas.administrator');
    expect(leadingRole(null)).toBeNull();
  });
});
