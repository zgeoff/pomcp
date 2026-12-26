import { expect, onTestFinished, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resolveBuildDirectory } from './resolve-build-directory.ts';

function setupTest() {
  const home = mkdtempSync(join(tmpdir(), 'player-'));

  onTestFinished(() => {
    rmSync(home, { recursive: true, force: true });
  });

  const folder = join(home, 'Documents', 'Path of Building (PoE2)');

  mkdirSync(folder, { recursive: true });

  return { home, folder, settings: join(folder, 'Settings.xml') };
}

test('it finds the installed PoE2 default', () => {
  const ctx = setupTest();

  expect(resolveBuildDirectory(ctx.home)).toBe(join(ctx.folder, 'Builds'));
});

test('it resolves escaped characters in Misc.buildPath', () => {
  const ctx = setupTest();

  writeFileSync(
    ctx.settings,
    `<PathOfBuilding2><Misc buildPath="${ctx.home}/This &amp; That/"/></PathOfBuilding2>`,
  );

  expect(resolveBuildDirectory(ctx.home)).toBe(join(ctx.home, 'This & That'));
});

test('it uses the explicit directory without reading broken settings', () => {
  const ctx = setupTest();

  writeFileSync(ctx.settings, 'broken');

  expect(resolveBuildDirectory(ctx.home, ctx.folder)).toBe(ctx.folder);
});

test('it refuses malformed settings without echoing contents', () => {
  const ctx = setupTest();

  writeFileSync(ctx.settings, 'broken');

  expect(resolveBuildDirectory(ctx.home)).toStrictEqual({
    kind: 'refused',
    message: 'Invalid PoE2 Settings.xml. Set --dir.',
  });
});
