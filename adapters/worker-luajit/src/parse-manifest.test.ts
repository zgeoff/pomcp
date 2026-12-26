import { expect, test } from 'bun:test';
import { parseManifest } from './parse-manifest.ts';

function setupTest() {
  const hash = 'a'.repeat(40);

  const names = [
    'Launch.lua',
    'Modules/Build.lua',
    'Classes/Item.lua',
    'Data/Global.lua',
    'TreeData/0_5/tree.lua',
    'lua/dkjson.lua',
  ];

  const files = names.map((name) => `<File sha1="${hash}" name="${name}"/>`).join('');
  const xml = `<PoBVersion><Version number="1.2.3"/><Source part="default" url="https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/{branch}/"/>${files}</PoBVersion>`;

  return { xml, names, hash };
}

test('it reads the installed version and only manifest Lua paths', () => {
  const ctx = setupTest();
  const xml = ctx.xml.replace('</PoBVersion>', '<File name="Assets/icon.png"/></PoBVersion>');

  expect(parseManifest(xml)).toStrictEqual({
    version: '1.2.3',
    files: new Map(ctx.names.map((name) => [name, ctx.hash])),
  });
});

test.each([
  '../Launch.lua',
  'Modules/../Launch.lua',
  'Modules/./Build.lua',
  'Data//File.lua',
  'Builds/Sample.lua',
  'Settings.lua',
  'C:/Data/File.lua',
  '/Data/File.lua',
  String.raw`Data/link\file.lua`,
  'Data/CON.lua',
  'Data/file:stream.lua',
  'Data/name&#10;end.lua',
  'Modules/Build.lua',
  'Data/a/b/c/d/e/f/g/h/i.lua',
])('it refuses a manifest that adds an unsafe path %s', (name) => {
  const ctx = setupTest();

  expect(
    parseManifest(
      ctx.xml.replace('</PoBVersion>', `<File name="${name}" sha1="${ctx.hash}"/></PoBVersion>`),
    ),
  ).toBeNull();
});

test.each([
  ['-PoE2', ''],
  ['1.2.3', ''],
  ['1.2.3', 'unknown'],
  ['PoBVersion', 'PoB'],
  ['<Version', '<Version number="1.2.4"/><Version'],
  ['<PoBVersion>', '<!DOCTYPE xml><PoBVersion>'],
  ['</PoBVersion>', ''],
  ['sha1=', 'invalid='],
])('it rejects an invalid installation manifest with %s changed to %s', (before, after) => {
  const ctx = setupTest();

  expect(parseManifest(ctx.xml.replace(before, after))).toBeNull();
});
