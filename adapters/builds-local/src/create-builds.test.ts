import { expect, onTestFinished, test } from 'bun:test';
import assert from 'node:assert/strict';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { checkBuilds } from '@pomcp/session/test-utils/check-builds';
import { createBuilds } from './create-builds.ts';

function setupTest() {
  const root = mkdtempSync(join(tmpdir(), 'pomcp-'));

  onTestFinished(() => {
    rmSync(root, { recursive: true, force: true });
  });

  return { root, builds: createBuilds(root, 'PoE2') };
}

test('it distinguishes duplicate names and excludes the proposal tree', async () => {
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

  const result = await ctx.builds.list();

  expect(result).toStrictEqual(['./Test', 'League/Test']);
});

test('it refuses an ambiguous basename', async () => {
  const ctx = setupTest();

  mkdirSync(join(ctx.root, 'League'));
  writeFileSync(join(ctx.root, 'Test.xml'), '<PathOfBuilding2><Build/></PathOfBuilding2>');

  writeFileSync(
    join(ctx.root, 'League', 'Test.xml'),
    '<PathOfBuilding2><Build/></PathOfBuilding2>',
  );

  const result = await ctx.builds.open('Test');

  expect(result).toStrictEqual({
    kind: 'refused',
    message: expect.stringContaining('Ambiguous'),
  });
});

test.each(['../Secret', '/etc/passwd', 'pomcp/Secret', 'Linked'])(
  'it refuses to open %s outside the inventory',
  async (name) => {
    const ctx = setupTest();

    symlinkSync(join(ctx.root, 'Missing'), join(ctx.root, 'Linked.xml'));

    const result = await ctx.builds.open(name);

    expect(result).toStrictEqual({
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

  const source = ctx.builds.read('Test');

  assert.ok(source.kind === 'saved');

  const result = ctx.builds.propose(source, 'Ring', xml);

  expect(result).toStrictEqual({ kind: 'refused', message: expect.stringContaining('links') });
});

test('it leaves an existing variant untouched', () => {
  const ctx = setupTest();
  const xml = '<PathOfBuilding2><Build/></PathOfBuilding2>';

  writeFileSync(join(ctx.root, 'Test.xml'), xml);
  mkdirSync(join(ctx.root, 'pomcp', 'PoE2', 'Test'), { recursive: true });

  const path = join(ctx.root, 'pomcp', 'PoE2', 'Test', 'Ring.xml');

  writeFileSync(path, 'keep');

  const source = ctx.builds.read('Test');

  assert.ok(source.kind === 'saved');

  const result = ctx.builds.propose(source, 'Ring', xml);

  expect({
    files: readdirSync(join(ctx.root, 'pomcp', 'PoE2', 'Test')),
    result,
    contents: readFileSync(path, 'utf8'),
  }).toStrictEqual({
    result: { kind: 'refused', message: expect.stringContaining('unused name') },
    contents: 'keep',
    files: ['Ring.xml'],
  });
});

test('it refuses a proposal after an edit to the original', () => {
  const ctx = setupTest();
  const xml = '<PathOfBuilding2><Build/></PathOfBuilding2>';

  writeFileSync(join(ctx.root, 'Test.xml'), xml);

  const source = ctx.builds.read('Test');

  assert.ok(source.kind === 'saved');

  writeFileSync(join(ctx.root, 'Test.xml'), `${xml}\n`);

  expect(ctx.builds.propose(source, 'Ring', xml)).toStrictEqual({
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

test('it keeps a second XML suffix in a saved name', async () => {
  const ctx = setupTest();
  const xml = '<PathOfBuilding2><Build/></PathOfBuilding2>';

  writeFileSync(join(ctx.root, 'Ranger.xml.xml'), xml);

  writeFileSync(
    join(ctx.root, 'Ranger.xml'),
    '<PathOfBuilding2><Build level="2"/></PathOfBuilding2>',
  );

  const opened = await ctx.builds.open('Ranger.xml');

  expect(opened).toStrictEqual({ kind: 'saved', name: 'Ranger.xml', xml });
});

test('it stops scanning an excessively deep tree', async () => {
  const ctx = setupTest();

  mkdirSync(join(ctx.root, 'a/'.repeat(26)), { recursive: true });

  const names = await ctx.builds.list();

  expect(names).toStrictEqual({ kind: 'refused', message: expect.stringContaining('smaller') });
});

test('it excludes malformed files and PoE1 builds from discovery', async () => {
  const ctx = setupTest();

  writeFileSync(join(ctx.root, 'Bad.xml'), '<PathOfBuilding2>');
  writeFileSync(join(ctx.root, 'Old.xml'), '<PathOfBuilding><Build/></PathOfBuilding>');

  const names = await ctx.builds.list();

  expect(names).toStrictEqual([]);
});

test('it supports the saved builds contract', async () => {
  const ctx = setupTest();

  writeFileSync(join(ctx.root, 'Sample.xml'), '<PathOfBuilding2><Build/></PathOfBuilding2>');

  await checkBuilds(ctx.builds);
});

test.each([
  ['PoE1', 'PathOfBuilding', 'PathOfBuilding2'],
  ['PoE2', 'PathOfBuilding2', 'PathOfBuilding'],
] as const)('it lists only %s saves in a shared folder', async (game, root, other) => {
  const ctx = setupTest();

  writeFileSync(join(ctx.root, 'Mine.xml'), `<${root}><Build/></${root}>`);
  writeFileSync(join(ctx.root, 'Other.xml'), `<${other}><Build/></${other}>`);

  const names = await createBuilds(ctx.root, game).list();

  expect(names).toStrictEqual(['Mine']);
});

test.each([
  ['PoE1', 'PathOfBuilding2'],
  ['PoE2', 'PathOfBuilding'],
] as const)('it refuses another game’s share code for %s', (game, other) => {
  const ctx = setupTest();
  const share = deflateSync(`<${other}><Build/></${other}>`).toString('base64url');

  expect(createBuilds(ctx.root, game).decode(share)).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining(game),
  });
});

test('it refuses PoE2 XML as a proposal for a PoE1 original', () => {
  const ctx = setupTest();
  const first = createBuilds(ctx.root, 'PoE1');

  writeFileSync(join(ctx.root, 'Mine.xml'), '<PathOfBuilding><Build/></PathOfBuilding>');

  const source = first.read('Mine');

  assert.ok(source.kind === 'saved');

  expect(
    first.propose(source, 'Wrong', '<PathOfBuilding2><Build/></PathOfBuilding2>'),
  ).toMatchObject({
    kind: 'refused',
    message: expect.stringContaining('PoE1'),
  });
});

test('it keeps same-named proposals for different games in separate folders', () => {
  const ctx = setupTest();
  const first = createBuilds(ctx.root, 'PoE1');

  mkdirSync(join(ctx.root, 'League'));

  writeFileSync(
    join(ctx.root, 'League', 'Sample.xml'),
    '<PathOfBuilding><Build/></PathOfBuilding>',
  );

  writeFileSync(join(ctx.root, 'Sample.xml'), '<PathOfBuilding2><Build/></PathOfBuilding2>');

  const scion = first.read('League/Sample');
  const ranger = ctx.builds.read('Sample');

  assert.ok(scion.kind === 'saved' && ranger.kind === 'saved');
  first.propose(scion, 'Gold', scion.xml);

  const result = ctx.builds.propose(ranger, 'Gold', ranger.xml);

  expect(result).toBe(join(ctx.root, 'pomcp', 'PoE2', 'Sample', 'Gold.xml'));
});
