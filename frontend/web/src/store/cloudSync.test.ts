import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardData, BoardMeta } from '../types';

/** A pretend server: boards by id, each with its content and version, like /v1/canvas/boards. */
const server = vi.hoisted(() => {
  type Row = { id: string; name: string; version: number; content: Record<string, unknown>; createdAt: string; updatedAt: string; workspaceId: string };
  const boards = new Map<string, Row>();
  let seq = 0;
  let offline = false;
  const check = () => {
    if (offline) throw new Error('offline');
  };
  const summary = (r: Row) => ({ id: r.id, name: r.name, version: r.version, revision: r.version, elementCount: (r.content.elements as unknown[]).length, createdAt: r.createdAt, updatedAt: r.updatedAt, workspaceId: r.workspaceId });
  return {
    boards,
    setOffline: (v: boolean) => (offline = v),
    reset: () => {
      boards.clear();
      seq = 0;
      offline = false;
    },
    /** Another device saves: the server moves on without this browser. */
    editElsewhere: (id: string, content: Record<string, unknown>) => {
      const r = boards.get(id)!;
      r.content = content;
      r.version++;
    },
    api: {
      // like the server: a workspace's boards, the person's own when none is named
      listCloudBoards: async (workspace?: string) => (check(), [...boards.values()].filter((r) => r.workspaceId === (workspace ?? 'ws_own')).map(summary)),
      createCloudBoard: async (name: string, content: Record<string, unknown>, workspace?: string) => {
        check();
        const r = { id: `srv${++seq}`, name, version: 1, content, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), workspaceId: workspace ?? 'ws_own' };
        boards.set(r.id, r);
        return summary(r);
      },
      getCloudBoard: async (id: string) => (check(), summary(boards.get(id)!)),
      getCloudContent: async (id: string) => (check(), { content: structuredClone(boards.get(id)!.content), version: boards.get(id)!.version }),
      saveCloudContent: async (id: string, version: number, content: Record<string, unknown>) => {
        check();
        const r = boards.get(id)!;
        if (r.version !== version) return { saved: false, conflict: true, currentVersion: r.version };
        r.content = content;
        r.version++;
        return { saved: true, version: r.version, revision: r.version };
      },
      renameCloudBoard: async (id: string, name: string) => {
        check();
        boards.get(id)!.name = name;
      },
      deleteCloudBoard: async (id: string) => (check(), void boards.delete(id)),
    },
  };
});

vi.mock('../platform/cloudBoards', () => server.api);

/** The person's workspaces: their own, and one shared by their organisation. */
const spaces = vi.hoisted(() => ({
  list: [
    { id: 'ws_own', name: 'Personal', slug: 'personal', description: null, personal: true },
    { id: 'ws_team', name: 'Design team', slug: 'design-team', description: null, personal: false },
  ],
  current: 'ws_own',
}));
vi.mock('../platform/workspaces', () => ({
  currentWorkspace: () => spaces.list.find((w) => w.id === spaces.current) ?? null,
  loadWorkspaces: async () => spaces.list,
}));
/** Nothing shared with Ada, and no organisation settings: the deployment's own offer stands. */
const shared = vi.hoisted(() => ({ boards: [] as { board: unknown; role: string }[] }));
vi.mock('../platform/sharing', () => ({
  listSharedWithMe: async () => {
    if (!shared.boards) throw new Error('offline');
    return shared.boards;
  },
  organisationAllows: () => true,
  useOrganisationSettings: { getState: () => ({ settings: null }) },
}));
vi.mock('../platform/clientConfig', async (original) => ({
  ...(await original<typeof import('../platform/clientConfig')>()),
  clientConfig: () => ({ signIn: { enabled: true } }),
}));

const { useSession } = await import('../platform/session');
const { storage } = await import('../storage/storage');
const { useStore } = await import('./store');
const sync = await import('./cloudSync');

const ADA = { id: 'u_ada', email: 'ada@example.test', firstName: 'Ada', lastName: 'L', roles: [], mfaEnabled: false };
const signedInAs = (user: typeof ADA | null) => useSession.setState({ status: user ? 'signed-in' : 'signed-out', user });

const board = (id: string, ...elementIds: string[]): [BoardMeta, BoardData] => [
  { id, name: `Board ${id}`, createdAt: 1, updatedAt: 1, elementCount: elementIds.length },
  { id, elements: elementIds.map((e) => ({ id: e }) as never), viewport: { x: 0, y: 0, zoom: 1 }, code: '' },
];

/** A local edit, as the board store makes one: save here, then tell the sync. */
async function editHere(id: string, ...elementIds: string[]) {
  const [meta, data] = board(id, ...elementIds);
  await storage.saveBoard({ ...meta, name: (await storage.listBoards()).find((b) => b.id === id)?.name ?? meta.name }, data);
  sync.noteLocalChange(id, 60_000);
}

beforeEach(async () => {
  server.reset();
  spaces.current = 'ws_own';
  localStorage.clear();
  signedInAs(ADA);
  useStore.setState({ boards: [] });
  shared.boards = [];
});

describe('Canvas cloud sync', () => {
  it('keeps a board on the cloud, then sends each change on top of the last version', async () => {
    await storage.saveBoard(...board('b1', 'a'));
    await sync.moveToCloud('b1');
    const link = sync.linkOf('b1')!;
    expect(link).toMatchObject({ owner: 'u_ada', version: 1 });
    expect(server.boards.get(link.id)!.content.elements).toEqual([{ id: 'a' }]);

    await editHere('b1', 'a', 'b');
    expect(sync.linkOf('b1')!.dirty).toBe(true);
    await sync.syncBoard('b1');
    expect(sync.linkOf('b1')).toMatchObject({ version: 2, dirty: false });
    expect(server.boards.get(link.id)!.content.elements).toEqual([{ id: 'a' }, { id: 'b' }]);
  });

  it('keeps both versions when another device saved first, and says so', async () => {
    const toast = vi.fn();
    useStore.setState({ toast });
    await storage.saveBoard(...board('b1', 'a'));
    await sync.moveToCloud('b1');
    const id = sync.linkOf('b1')!.id;

    server.editElsewhere(id, { elements: [{ id: 'theirs' }] });
    await editHere('b1', 'mine');
    await sync.syncBoard('b1');

    // mine is current on the server, on top of their version
    expect(server.boards.get(id)!.content.elements).toEqual([{ id: 'mine' }]);
    expect(sync.linkOf('b1')).toMatchObject({ version: 3, dirty: false });
    // theirs survives as a copy, on the server and in this browser
    const copy = [...server.boards.values()].find((b) => b.name === 'Board b1 (other copy)')!;
    expect(copy.content.elements).toEqual([{ id: 'theirs' }]);
    expect((await storage.loadBoard(copy.id))?.elements).toEqual([{ id: 'theirs' }]);
    expect(toast).toHaveBeenCalledWith(expect.stringContaining('Board b1 (other copy)'), 'info');
  });

  it('keeps changes waiting while offline and sends them when it can', async () => {
    await storage.saveBoard(...board('b1', 'a'));
    await sync.moveToCloud('b1');
    server.setOffline(true);
    await editHere('b1', 'a', 'offline');
    await sync.syncBoard('b1');
    expect(sync.linkOf('b1')!.dirty).toBe(true);
    expect(sync.unsyncedCount()).toBe(1);

    server.setOffline(false);
    await sync.syncWaiting();
    expect(sync.linkOf('b1')!.dirty).toBe(false);
    expect(server.boards.get(sync.linkOf('b1')!.id)!.content.elements).toEqual([{ id: 'a' }, { id: 'offline' }]);
  });

  it('stays waiting when more changes came in while a save was on its way', async () => {
    await storage.saveBoard(...board('b1', 'a'));
    await sync.moveToCloud('b1');
    await editHere('b1', 'a', 'b');
    // the server holds this save open while another edit lands here
    const original = server.api.saveCloudContent;
    let release: (() => void) | undefined;
    server.api.saveCloudContent = async (...args: Parameters<typeof original>) => {
      await new Promise<void>((r) => (release = r));
      return original(...args);
    };
    const sending = sync.syncBoard('b1');
    await vi.waitFor(() => expect(release).toBeDefined());
    sync.noteLocalChange('b1', 60_000);
    release!();
    await sending;
    server.api.saveCloudContent = original;
    expect(sync.linkOf('b1')!.dirty).toBe(true);
  });

  it('lists boards from other devices and downloads one when it opens', async () => {
    const elsewhere = await server.api.createCloudBoard('From my laptop', { elements: [{ id: 'x' }] });
    const list = await sync.listBoardsWithCloud();
    const listed = list.find((b) => b.id === elsewhere.id)!;
    expect(listed).toMatchObject({ cloudOnly: true, name: 'From my laptop' });

    useStore.setState({ boards: list });
    await sync.prepareOpen(listed.id);
    expect((await storage.loadBoard(listed.id))?.elements).toEqual([{ id: 'x' }]);
    expect(sync.linkOf(listed.id)).toMatchObject({ id: elsewhere.id, dirty: false });
  });

  it('brings this copy up to date when another device saved and nothing here is waiting', async () => {
    await storage.saveBoard(...board('b1', 'a'));
    await sync.moveToCloud('b1');
    server.editElsewhere(sync.linkOf('b1')!.id, { elements: [{ id: 'newer' }] });
    await sync.prepareOpen('b1');
    expect((await storage.loadBoard('b1'))?.elements).toEqual([{ id: 'newer' }]);
  });

  it('never syncs another account’s boards, and signing out forgets only that person’s', async () => {
    await storage.saveBoard(...board('ada', 'a'));
    await sync.moveToCloud('ada');
    await storage.saveBoard(...board('local', 'l'));

    signedInAs({ ...ADA, id: 'u_grace' });
    await editHere('ada', 'grace-edit');
    await sync.syncBoard('ada');
    expect(server.boards.get(sync.linkOf('ada')!.id)!.content.elements).toEqual([{ id: 'a' }]);

    await sync.forgetCloudBoards('u_ada');
    expect(await storage.loadBoard('ada')).toBeNull();
    expect(await storage.loadBoard('local')).not.toBeNull();
    expect(sync.linkOf('ada')).toBeUndefined();
  });

  it('does nothing without Canvas cloud (signed out)', async () => {
    signedInAs(null);
    await storage.saveBoard(...board('b1', 'a'));
    expect(sync.cloudAvailable()).toBe(false);
    expect((await sync.listBoardsWithCloud()).map((b) => b.id)).toEqual(['b1']);
  });

  it('keeps a board in the workspace being shown, and lists each workspace’s own boards', async () => {
    spaces.current = 'ws_team';
    await storage.saveBoard(...board('b1', 'a'));
    await sync.moveToCloud('b1');
    const link = sync.linkOf('b1')!;
    expect(link.workspace).toBe('ws_team');
    expect(server.boards.get(link.id)!.workspaceId).toBe('ws_team');

    // someone else's board in the shared workspace shows there, and not in the person's own
    const theirs = await server.api.createCloudBoard('Team map', { elements: [] }, 'ws_team');
    expect((await sync.listBoardsWithCloud()).map((b) => b.id)).toEqual(expect.arrayContaining(['b1', theirs.id]));
    spaces.current = 'ws_own';
    const own = (await sync.listBoardsWithCloud()).map((b) => b.id);
    expect(own).not.toContain('b1');
    expect(own).not.toContain(theirs.id);
  });

  it('never takes a shared board off Canvas cloud from one browser', async () => {
    spaces.current = 'ws_team';
    await storage.saveBoard(...board('b1', 'a'));
    await sync.moveToCloud('b1');
    expect(sync.canKeepOnlyHere(sync.linkOf('b1'))).toBe(false);
    await sync.keepOnlyHere('b1');
    expect(server.boards.size).toBe(1);

    spaces.current = 'ws_own';
    await storage.saveBoard(...board('b2', 'a'));
    await sync.moveToCloud('b2');
    expect(sync.canKeepOnlyHere(sync.linkOf('b2'))).toBe(true);
  });

  it('lists a board shared with the person in every workspace, and sends only an editor’s changes', async () => {
    const theirs = await server.api.createCloudBoard('Grace’s map', { elements: [{ id: 'g' }] }, 'ws_grace');
    shared.boards = [{ board: theirs, role: 'Viewer' }];
    for (const ws of ['ws_own', 'ws_team']) {
      spaces.current = ws;
      const listed = (await sync.listBoardsWithCloud()).find((b) => b.id === theirs.id);
      expect(listed).toMatchObject({ cloudOnly: true, server: { role: 'Viewer' } });
    }
    await sync.refreshBoards();
    await sync.prepareOpen(theirs.id);
    expect(sync.linkOf(theirs.id)).toMatchObject({ role: 'Viewer', version: 1 });
    expect(sync.canKeepOnlyHere(sync.linkOf(theirs.id))).toBe(false);

    // a viewer's copy never goes back
    await editHere(theirs.id, 'g', 'mine');
    await sync.syncBoard(theirs.id);
    expect(server.boards.get(theirs.id)!.content.elements).toEqual([{ id: 'g' }]);

    // made an editor: their changes are sent like their own
    shared.boards = [{ board: theirs, role: 'Editor' }];
    await sync.listBoardsWithCloud();
    expect(sync.linkOf(theirs.id)!.role).toBe('Editor');
    await editHere(theirs.id, 'g', 'mine');
    await sync.syncBoard(theirs.id);
    expect(server.boards.get(theirs.id)!.content.elements).toEqual([{ id: 'g' }, { id: 'mine' }]);

    // asking failed: nothing changes here
    server.setOffline(false);
    const before = sync.linkOf(theirs.id);
    shared.boards = null as never;
    await sync.listBoardsWithCloud().catch(() => undefined);
    expect(sync.linkOf(theirs.id)).toEqual(before);

    // the share ended: this browser's copy of their board goes with it
    shared.boards = [];
    expect((await sync.listBoardsWithCloud()).find((b) => b.id === theirs.id)).toBeUndefined();
    expect(sync.linkOf(theirs.id)).toBeUndefined();
    expect(await storage.loadBoard(theirs.id)).toBeFalsy();
  });
});
