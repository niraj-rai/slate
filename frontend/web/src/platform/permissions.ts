/**
 * What the signed-in person may do on the server (docs/platform-plan.md §7): their roles' permissions,
 * which the server resolves and sends with `/platform/auth/me`.
 *
 * Only Canvas cloud is gated. Boards in this browser are the person's own, so signed out (or in the
 * Local edition) everything is allowed. While the answer is on its way, actions show as allowed: the
 * server checks every request anyway, and hiding them for a moment would make the screen jump.
 */
import { useSession, type SignedInUser } from './session';
import { currentWorkspace, useWorkspaces } from './workspaces';

export const Permissions = {
  viewBoards: 'canvas.boards.view',
  createBoards: 'canvas.boards.create',
  editBoards: 'canvas.boards.edit',
  deleteBoards: 'canvas.boards.delete',
  shareBoards: 'canvas.boards.share',
  exportBoards: 'canvas.boards.export',
} as const;

export type Permission = (typeof Permissions)[keyof typeof Permissions] | (string & {});

/**
 * Whether a person (or nobody signed in) may do something. In a workspace, it's what they may do
 * there, which can be more than their organisation role (a role given in that workspace).
 */
export function allows(user: SignedInUser | null, permission: Permission, workspacePermissions?: string[]): boolean {
  if (!user?.permissions) return true;
  return user.permissions.includes(permission) || !!workspacePermissions?.includes(permission);
}

/** For code outside React: the signed-in person, in the workspace being shown, now. */
export const can = (permission: Permission) => allows(useSession.getState().user, permission, currentWorkspace()?.permissions);

/** For screens: re-renders when the person, their permissions or the workspace being shown change. */
export function useCan(permission: Permission): boolean {
  const user = useSession((s) => s.user);
  const here = useWorkspaces((s) => s.list.find((w) => w.id === s.current)?.permissions);
  return allows(user, permission, here);
}

/** The person's most senior Canvas role, for showing beside their name (null for a plain member). */
const ORDER = ['canvas.administrator', 'canvas.workspace-admin', 'canvas.editor', 'canvas.commenter', 'canvas.viewer', 'canvas.guest'] as const;
export type CanvasRole = (typeof ORDER)[number];
export function leadingRole(user: SignedInUser | null): CanvasRole | null {
  return ORDER.find((r) => user?.roles.includes(r)) ?? null;
}
