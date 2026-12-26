import { expect, test } from 'bun:test';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { resolveInstallation } from './resolve-installation.ts';
import { seedInstallation } from './test-utils/seed-installation.ts';

function setupTest() {
  const parent = createTempDir('pomcp-select-').path;

  return {
    parent,
    first: join(parent, 'Path of Building Community'),
    second: join(parent, 'Path of Building Community (PoE2)'),
  };
}

test.each(['', 'relative', '//server/share', '/missing'])(
  'it refuses an invalid override %j even with a working default',
  (path) => {
    const ctx = setupTest();

    seedInstallation(ctx.second, '0.28.0');

    expect(resolveInstallation(path, ctx.parent)).toMatchObject({
      kind: 'refused',
      message: expect.stringContaining('POMCP_POB_DIR'),
    });
  },
);

test('it explains how to select a game without a default installation', () => {
  const ctx = setupTest();

  expect(resolveInstallation(undefined, ctx.parent)).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('POMCP_POB_DIR'),
  });
});

test.each([
  ['first', 'PoE1'],
  ['second', 'PoE2'],
] as const)('it selects the sole Windows folder %s for %s', (key, game) => {
  const ctx = setupTest();

  seedInstallation(ctx[key], '1.2.3', game);

  expect(resolveInstallation(undefined, ctx.parent)).toStrictEqual({
    kind: 'selected',
    game,
    path: ctx[key],
    reason: 'Windows default',
  });
});

test('it asks the player to choose even if one installation is incomplete', () => {
  const ctx = setupTest();

  mkdirSync(ctx.first);
  seedInstallation(ctx.second, '0.28.0');

  expect(resolveInstallation(undefined, ctx.parent)).toMatchObject({
    kind: 'refused',
    message: expect.stringMatching(/both.*POMCP_POB_DIR/u),
  });
});

test('it never picks between two valid installations', () => {
  const ctx = setupTest();

  seedInstallation(ctx.first, '2.69.1', 'PoE1');
  seedInstallation(ctx.second, '0.28.0');

  expect(resolveInstallation(undefined, ctx.parent)).toMatchObject({
    kind: 'refused',
    message: expect.stringMatching(/both.*POMCP_POB_DIR/u),
  });
});

test('it identifies an override by manifest even with a misleading path and version', () => {
  const ctx = setupTest();

  seedInstallation(ctx.first, '2.69.1');
  seedInstallation(ctx.second, '0.28.0', 'PoE1');

  expect(resolveInstallation(ctx.second, ctx.parent)).toStrictEqual({
    kind: 'selected',
    game: 'PoE1',
    path: ctx.second,
    reason: 'POMCP_POB_DIR',
  });
});

test('it ignores a regular file with the other game’s folder name', () => {
  const ctx = setupTest();

  writeFileSync(ctx.first, '');
  seedInstallation(ctx.second, '0.28.0');

  expect(resolveInstallation(undefined, ctx.parent)).toStrictEqual({
    kind: 'selected',
    game: 'PoE2',
    path: ctx.second,
    reason: 'Windows default',
  });
});

test('it does not switch games when a linked default cannot be verified', () => {
  const ctx = setupTest();

  seedInstallation(ctx.second, '0.28.0');
  symlinkSync(ctx.second, ctx.first, 'junction');

  expect(resolveInstallation(undefined, ctx.parent)).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('POMCP_POB_DIR'),
  });
});
