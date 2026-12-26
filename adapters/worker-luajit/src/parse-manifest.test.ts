import { expect, test } from 'bun:test';
import { parseManifest } from './parse-manifest.ts';
import { buildMockManifest } from './test-utils/build-mock-manifest.ts';

test('it reads the installed version and only manifest Lua paths', () => {
  const manifest = buildMockManifest();
  const xml = manifest.xml.replace('</PoBVersion>', '<File name="Assets/icon.png"/></PoBVersion>');

  expect(parseManifest(xml)).toStrictEqual({
    version: '1.2.3',
    files: new Map(manifest.names.map((name) => [name, manifest.hash])),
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
  const manifest = buildMockManifest();

  expect(
    parseManifest(
      manifest.xml.replace(
        '</PoBVersion>',
        `<File name="${name}" sha1="${manifest.hash}"/></PoBVersion>`,
      ),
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
  const manifest = buildMockManifest();

  expect(parseManifest(manifest.xml.replace(before, after))).toBeNull();
});
