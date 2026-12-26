import { expect, onTestFinished, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createBuilds } from './create-builds.ts';

function setupTest() {
  const root = mkdtempSync(join(tmpdir(), 'pomcp-'));

  onTestFinished(() => {
    rmSync(root, { recursive: true, force: true });
  });

  return { root, builds: createBuilds(root) };
}

test('it distinguishes duplicate names and excludes the proposal tree', () => {
  const ctx = setupTest();

  mkdirSync(join(ctx.root, 'League'));
  mkdirSync(join(ctx.root, 'pomcp'));
  writeFileSync(join(ctx.root, 'Test.xml'), '<PathOfBuilding2><Build/></PathOfBuilding2>');

  writeFileSync(
    join(ctx.root, 'League', 'Test.xml'),
    '<PathOfBuilding2><Build/></PathOfBuilding2>',
  );

  writeFileSync(
    join(ctx.root, 'pomcp', 'Hidden.xml'),
    '<PathOfBuilding2><Build/></PathOfBuilding2>',
  );

  expect(ctx.builds.list()).toStrictEqual(['./Test', 'League/Test']);
});

test('it refuses an ambiguous basename', () => {
  const ctx = setupTest();

  mkdirSync(join(ctx.root, 'League'));
  writeFileSync(join(ctx.root, 'Test.xml'), '<PathOfBuilding2><Build/></PathOfBuilding2>');

  writeFileSync(
    join(ctx.root, 'League', 'Test.xml'),
    '<PathOfBuilding2><Build/></PathOfBuilding2>',
  );

  expect(ctx.builds.open('Test')).toStrictEqual({
    kind: 'refused',
    message: expect.stringContaining('Ambiguous'),
  });
});

test.each(['../Secret', '/etc/passwd', 'pomcp/Secret', 'Linked'])(
  'it refuses to open %s outside the inventory',
  (name) => {
    const ctx = setupTest();

    symlinkSync(join(ctx.root, 'Missing'), join(ctx.root, 'Linked.xml'));

    expect(ctx.builds.open(name)).toStrictEqual({
      kind: 'refused',
      message: expect.stringContaining('Unknown'),
    });
  },
);

test('it refuses a symlink in place of the proposal folder', () => {
  const ctx = setupTest();
  const xml = '<PathOfBuilding2><Build/></PathOfBuilding2>';

  writeFileSync(join(ctx.root, 'Test.xml'), xml);
  symlinkSync(ctx.root, join(ctx.root, 'pomcp'), 'dir');

  const result = ctx.builds.propose({ kind: 'saved', name: 'Test', xml }, 'Ring', xml);

  expect(result).toStrictEqual({ kind: 'refused', message: expect.stringContaining('links') });
});

test('it leaves an existing variant untouched', () => {
  const ctx = setupTest();
  const xml = '<PathOfBuilding2><Build/></PathOfBuilding2>';

  writeFileSync(join(ctx.root, 'Test.xml'), xml);
  mkdirSync(join(ctx.root, 'pomcp', 'Test'), { recursive: true });

  const path = join(ctx.root, 'pomcp', 'Test', 'Ring.xml');

  writeFileSync(path, 'keep');

  const result = ctx.builds.propose({ kind: 'saved', name: 'Test', xml }, 'Ring', xml);

  expect({ result, contents: readFileSync(path, 'utf8') }).toStrictEqual({
    result: { kind: 'refused', message: expect.stringContaining('unused name') },
    contents: 'keep',
  });
});

test('it refuses a proposal after an edit to the original', () => {
  const ctx = setupTest();
  const xml = '<PathOfBuilding2><Build/></PathOfBuilding2>';

  writeFileSync(join(ctx.root, 'Test.xml'), `${xml}\n`);

  expect(ctx.builds.propose({ kind: 'saved', name: 'Test', xml }, 'Ring', xml)).toStrictEqual({
    kind: 'refused',
    message: expect.stringContaining('changed'),
  });
});

test.each([
  '<PathOfBuilding><Build/></PathOfBuilding>',
  '<PathOfBuilding2/>',
  '<PathOfBuilding2><Build/>',
  '<!DOCTYPE a><PathOfBuilding2><Build/></PathOfBuilding2>',
  'bad-code',
])('it rejects non-build input %s', (text) => {
  const ctx = setupTest();

  expect(ctx.builds.decode(text)).toStrictEqual({ kind: 'refused', message: expect.any(String) });
});
