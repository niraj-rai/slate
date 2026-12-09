import { describe, expect, it } from 'vitest';
import { decrypt, encrypt, fromBase64Url, importRoomKeys, newRoom, newRoomKey, parseRoomHash, roomLink, roomLinkValid, toBase64Url } from './crypto';
import { sanitizeElement, cleanColor, cleanName } from './validate';
import { AUTH_TOKEN, ROOM_ID, WRITE_SECRET, readAuth, roomIdForWrite } from './protocol';

const newRoomId = async () => (await newRoom()).id;

describe('room links and keys', () => {
  it('makes ids, keys and write secrets the relay and the link format accept', async () => {
    const { id, key, write } = await newRoom();
    expect(id).toMatch(ROOM_ID);
    expect(write).toMatch(WRITE_SECRET);
    expect(fromBase64Url(key)).toHaveLength(16);
    expect(id).toBe(await roomIdForWrite(write));
    expect(parseRoomHash(`#room=${id},${key},${write}`)).toEqual({ id, key, write });
    expect(parseRoomHash(`#room=${id},${key}`)).toEqual({ id, key });
  });

  it('makes an edit link and a view-only link without the write secret', async () => {
    const room = await newRoom();
    const edit = new URL(roomLink(room)).hash;
    const view = new URL(roomLink(room, true)).hash;
    expect(parseRoomHash(edit)).toEqual(room);
    expect(parseRoomHash(view)).toEqual({ id: room.id, key: room.key });
    expect(view).not.toContain(room.write);
  });

  it('rejects broken links, and edit links whose write secret is not the room’s', async () => {
    expect(parseRoomHash('#room=short,key')).toBeNull();
    expect(parseRoomHash(`#room=${await newRoomId()}`)).toBeNull();
    expect(parseRoomHash(`#share=abc`)).toBeNull();
    const room = await newRoom();
    expect(await roomLinkValid(room)).toBe(true);
    expect(await roomLinkValid({ id: room.id, key: room.key })).toBe(true);
    expect(await roomLinkValid({ ...room, write: (await newRoom()).write })).toBe(false);
  });

  it('reads the join token and write secret from an AUTH frame', () => {
    const token = 'a'.repeat(64);
    const write = 'b'.repeat(22);
    const enc = (s: string) => new TextEncoder().encode(s);
    expect(readAuth(enc(token))).toEqual({ token, write: null });
    expect(readAuth(enc(`${token},${write}`))).toEqual({ token, write });
    expect(readAuth(enc(`${token},short`))).toBeNull();
    expect(readAuth(enc(`${token},${write},x`))).toBeNull();
    expect(readAuth(enc('nope'))).toBeNull();
  });

  it('round-trips base64url', () => {
    const b = crypto.getRandomValues(new Uint8Array(33));
    expect(fromBase64Url(toBase64Url(b))).toEqual(b);
  });

  it('derives the same join token from the same link, and different ones otherwise', async () => {
    const room = { id: await newRoomId(), key: newRoomKey() };
    const a = await importRoomKeys(room);
    const b = await importRoomKeys(room);
    const other = await importRoomKeys({ id: room.id, key: newRoomKey() });
    expect(a.auth).toMatch(AUTH_TOKEN);
    expect(a.auth).toBe(b.auth);
    expect(other.auth).not.toBe(a.auth);
    // the token doesn't contain the key
    expect(a.auth).not.toContain(Buffer.from(fromBase64Url(room.key)).toString('hex'));
  });
});

describe('encryption', () => {
  it('round-trips, uses a fresh IV each time, and rejects the wrong key or changed data', async () => {
    const { aes } = await importRoomKeys({ id: await newRoomId(), key: newRoomKey() });
    const { aes: wrong } = await importRoomKeys({ id: await newRoomId(), key: newRoomKey() });
    const msg = new TextEncoder().encode('Secret plan 42');
    const a = await encrypt(aes, msg);
    const b = await encrypt(aes, msg);
    expect([...(await decrypt(aes, a))]).toEqual([...msg]);
    expect([...a.subarray(0, 12)]).not.toEqual([...b.subarray(0, 12)]);
    expect(Buffer.from(a).includes(Buffer.from(msg))).toBe(false);
    await expect(decrypt(wrong, a)).rejects.toThrow();
    const tampered = a.slice();
    tampered[20] ^= 1;
    await expect(decrypt(aes, tampered)).rejects.toThrow();
    await expect(decrypt(aes, a.subarray(0, 10))).rejects.toThrow();
  });
});

describe('remote data checks', () => {
  it('keeps valid fields and replaces bad ones with defaults', () => {
    const el = sanitizeElement('abc', {
      type: 'arrow',
      x: 10,
      y: Infinity,
      width: -1,
      strokeColor: 'x'.repeat(500),
      points: [
        [0, 0],
        [5, 5],
      ],
      startBinding: { elementId: 'not valid!' },
      endBinding: { elementId: 'b1', anchor: [2, 0.5] },
      imageData: 'data:text/html;base64,PHNjcmlwdD4=',
      text: 42,
      groupIds: ['g1', '<bad>'],
    })!;
    expect(el).toMatchObject({ id: 'abc', type: 'arrow', x: 10, y: 0, width: 0, points: [[0, 0], [5, 5]], endBinding: { elementId: 'b1' }, text: '' });
    expect(el.strokeColor.length).toBeLessThan(64);
    expect(el.startBinding).toBeNull();
    expect(el.imageData).toBeUndefined();
    expect(el.groupIds).toEqual([]);
  });

  it('skips unknown types and bad ids', () => {
    expect(sanitizeElement('a', { type: 'iframe' })).toBeNull();
    expect(sanitizeElement('a b', { type: 'rectangle' })).toBeNull();
    expect(sanitizeElement('ok', { type: 'rectangle' })).not.toBeNull();
  });

  it('cleans names and colours', () => {
    expect(cleanName('Ana\u0000<b>x</b>' + 'y'.repeat(100))).toHaveLength(40);
    expect(cleanName('  Ben\n')).toBe('Ben');
    expect(cleanColor('red')).toBe('#868e96');
    expect(cleanColor('#abc')).toBe('#abc');
    expect(cleanColor('#abcdef;background:url(x)')).toBe('#868e96');
  });
});
