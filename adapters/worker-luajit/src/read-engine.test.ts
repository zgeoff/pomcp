import { expect, test } from 'bun:test';
import { linkSync, renameSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { readEngine } from './read-engine.ts';
import { seedInstallation } from './test-utils/seed-installation.ts';

function setupTest() {
  const parent = createTempDir('pomcp-engine-').path;
  const folder = join(parent, 'Portable PoB');
  const manifest = join(folder, 'manifest.xml');

  return {
    parent,
    folder,
    manifest,
    installation: {
      kind: 'selected',
      path: folder,
      game: 'PoE2',
      reason: 'POMCP_POB_DIR',
    } as const,
  };
}

test('it checks LF sources against the updater’s CRLF hashes', () => {
  const ctx = setupTest();

  seedInstallation(ctx.folder, '2.3.4');

  expect(readEngine(ctx.installation)).toStrictEqual({
    kind: 'ready',
    version: '2.3.4',
    jewels: new Map(),
    trees: new Map(),
    sources: expect.any(Array),
  });
});

test('it refuses an incomplete manifest', () => {
  const ctx = setupTest();

  seedInstallation(ctx.folder, '2.3.4');
  writeFileSync(ctx.manifest, '<PoBVersion/>');

  expect(readEngine(ctx.installation)).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('manifest'),
  });
});

test('it identifies a file out of sync with the release', () => {
  const ctx = setupTest();

  seedInstallation(ctx.folder, '2.3.4');
  writeFileSync(join(ctx.folder, 'Data/Global.lua'), 'return false');

  expect(readEngine(ctx.installation)).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('Data/Global.lua'),
  });
});

test('it refuses a linked source folder even when its contents match', () => {
  const ctx = setupTest();

  seedInstallation(ctx.folder, '2.3.4');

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

  seedInstallation(ctx.folder, '2.3.4');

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

  seedInstallation(ctx.folder, '2.3.4');
  linkSync(ctx.manifest, join(ctx.parent, 'outside'));

  expect(readEngine(ctx.installation)).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('manifest'),
  });
});

test('it refuses a different game installed in the bound folder after reset', () => {
  const ctx = setupTest();

  seedInstallation(ctx.folder, '2.69.1', 'PoE1');

  expect(readEngine(ctx.installation)).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('Expected PoE2'),
  });
});

test('it checks the PoE1 foulborn data before starting', () => {
  const ctx = setupTest();

  seedInstallation(ctx.folder, '2.69.1', 'PoE1');
  writeFileSync(join(ctx.folder, 'Data/ModFoulbornMap.jsonc'), '{}');

  expect(readEngine({ ...ctx.installation, game: 'PoE1' })).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('ModFoulbornMap.jsonc'),
  });
});

test('it retains verified PoE1 tree bytes when the installation changes', () => {
  const ctx = setupTest();

  seedInstallation(ctx.folder, '2.69.1', 'PoE1');

  const snapshot = readEngine({ ...ctx.installation, game: 'PoE1' });

  writeFileSync(join(ctx.folder, 'TreeData/3_30/tree.lua'), 'changed');

  expect(
    snapshot.kind === 'ready' && snapshot.trees.get('src/TreeData/3_30/tree.lua')?.(),
  ).toStrictEqual(Buffer.from('return true\n'));
});
