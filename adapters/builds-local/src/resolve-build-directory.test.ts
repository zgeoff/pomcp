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
  writeFileSync(join(home, 'installed.cfg'), '');

  return {
    home,
    folder,
    installation: { game: 'PoE2', path: home } as const,
    settings: join(folder, 'Settings.xml'),
  };
}

test('it finds the installed PoE2 default', () => {
  const ctx = setupTest();

  expect(resolveBuildDirectory(ctx.home, ctx.installation)).toBe(join(ctx.folder, 'Builds'));
});

test('it resolves escaped characters in Misc.buildPath', () => {
  const ctx = setupTest();

  writeFileSync(
    ctx.settings,
    `<PathOfBuilding2><Misc buildPath="${ctx.home}/This &amp; That/"/></PathOfBuilding2>`,
  );

  expect(resolveBuildDirectory(ctx.home, ctx.installation)).toBe(join(ctx.home, 'This & That'));
});

test('it uses the explicit directory without reading broken settings', () => {
  const ctx = setupTest();

  writeFileSync(ctx.settings, 'broken');

  expect(resolveBuildDirectory(ctx.home, ctx.installation, ctx.folder)).toBe(ctx.folder);
});

test('it refuses malformed settings without echoing contents', () => {
  const ctx = setupTest();

  writeFileSync(ctx.settings, 'broken');

  expect(resolveBuildDirectory(ctx.home, ctx.installation)).toStrictEqual({
    kind: 'refused',
    message: 'Invalid PoE2 Settings.xml. Set --dir.',
  });
});

test('it reads PoE1 settings under OneDrive independently of PoE2', () => {
  const ctx = setupTest();
  const folder = join(ctx.home, 'OneDrive', 'Documents', 'Path of Building');

  mkdirSync(folder, { recursive: true });
  writeFileSync(ctx.settings, 'broken');

  writeFileSync(
    join(folder, 'Settings.xml'),
    `<PathOfBuilding><Misc buildPath="${ctx.home}/Scions"/></PathOfBuilding>`,
  );

  expect(resolveBuildDirectory(ctx.home, { path: ctx.home, game: 'PoE1' })).toBe(
    join(ctx.home, 'Scions'),
  );
});

test('it keeps portable builds beside the installation', () => {
  const ctx = setupTest();
  const path = join(ctx.home, 'Portable');

  mkdirSync(path);
  writeFileSync(ctx.settings, 'broken');

  expect(resolveBuildDirectory(ctx.home, { path, game: 'PoE2' })).toBe(join(path, 'Builds'));
});

test('it follows a portable build path for PoE1', () => {
  const ctx = setupTest();

  writeFileSync(
    ctx.settings,
    `<PathOfBuilding><Misc buildPath="${ctx.home}/Witches"/></PathOfBuilding>`,
  );

  expect(resolveBuildDirectory(ctx.home, { path: ctx.folder, game: 'PoE1' })).toBe(
    join(ctx.home, 'Witches'),
  );
});

test('it rejects settings from the other game', () => {
  const ctx = setupTest();

  writeFileSync(
    ctx.settings,
    `<PathOfBuilding><Misc buildPath="${ctx.home}/Witches"/></PathOfBuilding>`,
  );

  expect(resolveBuildDirectory(ctx.home, ctx.installation)).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('PoE2'),
  });
});
