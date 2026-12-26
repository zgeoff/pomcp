import { expect, test } from 'bun:test';
import { linkSync, mkdirSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { readEngine } from './read-engine.ts';

function setupTest() {
  const parent = createTempDir('pomcp-engine-').path;
  const folder = join(parent, 'Portable PoB');

  const names = [
    'Launch.lua',
    'Modules/Build.lua',
    'Classes/Item.lua',
    'Data/Global.lua',
    'TreeData/0_5/tree.lua',
    'lua/dkjson.lua',
  ];

  const hash = Bun.SHA1.hash('return true\r\n', 'hex');

  const entries = names.map((name) => {
    const path = join(folder, name);

    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, 'return true\n');

    return `<File name="${name}" sha1="${hash}"/>`;
  });

  const manifest = join(folder, 'manifest.xml');

  writeFileSync(
    manifest,
    `<PoBVersion><Version number="2.3.4"/><Source part="default" url="https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/{branch}/"/>${entries.join('')}</PoBVersion>`,
  );

  return {
    parent,
    folder,
    manifest,
    installation: { path: folder, reason: 'POMCP_POB_DIR' as const },
  };
}

test('it checks LF sources against the updater’s CRLF hashes', () => {
  const ctx = setupTest();

  expect(readEngine(ctx.installation)).toStrictEqual({
    kind: 'ready',
    version: '2.3.4',
    sources: expect.any(Buffer),
  });
});

test.each([undefined, '', 'relative', '//server/share'])(
  'it explains how to select a local installation for %j',
  (path) => {
    expect(readEngine({ path, reason: 'POMCP_POB_DIR' })).toMatchObject({
      kind: 'refused',
      message: expect.stringContaining('POMCP_POB_DIR'),
    });
  },
);

test('it refuses an incomplete manifest', () => {
  const ctx = setupTest();

  writeFileSync(ctx.manifest, '<PoBVersion/>');

  expect(readEngine(ctx.installation)).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('manifest'),
  });
});

test('it identifies a file out of sync with the release', () => {
  const ctx = setupTest();

  writeFileSync(join(ctx.folder, 'Data/Global.lua'), 'return false');

  expect(readEngine(ctx.installation)).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('Data/Global.lua'),
  });
});

test('it refuses a linked source folder even when its contents match', () => {
  const ctx = setupTest();
  const target = join(ctx.parent, 'outside');
  const data = join(ctx.folder, 'Data');

  renameSync(data, target);
  symlinkSync(target, data, 'junction');

  expect(readEngine(ctx.installation)).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('Data/Global.lua'),
  });
});

test('it refuses a manifest symlink', () => {
  const ctx = setupTest();
  const target = join(ctx.parent, 'outside');

  renameSync(ctx.manifest, target);
  symlinkSync(target, ctx.manifest);

  expect(readEngine(ctx.installation)).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('manifest'),
  });
});

test('it refuses a manifest with another hard link', () => {
  const ctx = setupTest();

  linkSync(ctx.manifest, join(ctx.parent, 'outside'));

  expect(readEngine(ctx.installation)).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('manifest'),
  });
});
