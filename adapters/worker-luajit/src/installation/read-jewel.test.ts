import { expect, test } from 'bun:test';
import { linkSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { createTempDir } from '@zgeoff/testing/fs';
import { readJewel } from './read-jewel.ts';

function setupTest() {
  const folder = createTempDir('pomcp-jewels-').path;
  const root = 'Data/TimelessJewelData';

  const files = new Map<string, string>();

  mkdirSync(join(folder, root), { recursive: true });

  const writeArchive = (name: string, bytes: Buffer) => {
    const path = `${root}/${name}`;

    writeFileSync(join(folder, path), bytes);

    files.set(path, Bun.SHA1.hash(bytes, 'hex'));
  };

  return { folder, root, files, writeArchive };
}

test('it ignores the desktop cache and reads a verified zlib stream', () => {
  const ctx = setupTest();

  ctx.writeArchive('LethalPride.bin', Buffer.from('old'));
  ctx.writeArchive('LethalPride.zip', deflateSync('verified'));

  expect(readJewel(ctx.folder, ctx.files, 'LethalPride')).toStrictEqual(Buffer.from('verified'));
});

test('it joins verified parts in numeric order and preserves binary bytes', () => {
  const ctx = setupTest();
  const bytes = Buffer.from([0, 10, 13, 255]);
  const compressed = deflateSync(bytes);

  ctx.writeArchive('GloriousVanity.zip.part1', compressed.subarray(4));
  ctx.writeArchive('GloriousVanity.zip.part0', compressed.subarray(0, 4));

  expect(readJewel(ctx.folder, ctx.files, 'GloriousVanity')).toStrictEqual(bytes);
});

test.each([
  ['.zip.part1', '.bin'],
  ['.zip.part0', '.zip.part2'],
  ['.zip', '.zip.part0'],
  ['.zip.part00', '.bin'],
  ['.bin', '.txt'],
])('it refuses incomplete or ambiguous sets starting with %s', (first, second) => {
  const ctx = setupTest();

  ctx.writeArchive(`AbyssTecrod${first}`, deflateSync('first'));
  ctx.writeArchive(`AbyssTecrod${second}`, deflateSync('second'));

  expect(readJewel(ctx.folder, ctx.files, 'AbyssTecrod')).toBeNull();
});

test.each([
  Buffer.from('invalid'),
  deflateSync(''),
  deflateSync('short').subarray(0, -1),
  Buffer.concat([deflateSync('valid'), Buffer.from('extra')]),
])('it refuses a malformed or empty table %#', (bytes) => {
  const ctx = setupTest();

  ctx.writeArchive('LethalPride.zip', bytes);

  expect(readJewel(ctx.folder, ctx.files, 'LethalPride')).toBeNull();
});

test('it refuses a part replaced after startup', () => {
  const ctx = setupTest();

  ctx.writeArchive('ElegantHubris.zip.part0', deflateSync('old'));

  writeFileSync(join(ctx.folder, ctx.root, 'ElegantHubris.zip.part0'), deflateSync('new'));

  expect(readJewel(ctx.folder, ctx.files, 'ElegantHubris')).toBeNull();
});

test('it refuses an archive with a second hard link', () => {
  const ctx = setupTest();

  ctx.writeArchive('LethalPride.zip', deflateSync('data'));

  linkSync(join(ctx.folder, ctx.root, 'LethalPride.zip'), join(ctx.folder, 'link'));

  expect(readJewel(ctx.folder, ctx.files, 'LethalPride')).toBeNull();
});
