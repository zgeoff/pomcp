import { expect, test } from 'bun:test';
import { buildMockManifest } from '../test-utils/build-mock-manifest.ts';
import { parseManifest } from './parse-manifest.ts';

test('it reads the installed version and only manifest Lua paths', () => {
  const manifest = buildMockManifest();
  const xml = manifest.xml.replace('</PoBVersion>', '<File name="Assets/icon.png"/></PoBVersion>');

  expect(parseManifest(xml)).toStrictEqual({
    game: 'PoE2',
    version: '1.2.3',
    jewels: new Map(),
    files: new Map(manifest.names.map((name) => [name, manifest.hash])),
  });
});

test('it keeps the short commit in an installed PoE1 beta version', () => {
  const manifest = buildMockManifest('2.3.4-abc123def', 'PoE1');
  const xml = manifest.xml.replace('<Version ', '<Version branch="beta" platform="win32" ');

  expect(parseManifest(xml)).toStrictEqual({
    game: 'PoE1',
    version: '2.3.4-abc123def',
    jewels: new Map(),
    files: new Map(manifest.names.map((name) => [name, manifest.hash])),
  });
});

test.each([
  '1.2.3-123abcd',
  '1.2.3-abc123def4567',
  '1.2.3-0123456789abcdef0123456789abcdef01234567',
])('it reads the upstream beta version %s without installer attributes', (version) => {
  const manifest = buildMockManifest(version);

  expect(parseManifest(manifest.xml)).toStrictEqual({
    game: 'PoE2',
    version,
    jewels: new Map(),
    files: new Map(manifest.names.map((name) => [name, manifest.hash])),
  });
});

test.each([
  '1.2-abc123def',
  '1.2.3-beta',
  '1.2.3-abc123',
  '1.2.3-0123456789abcdef0123456789abcdef012345678',
  '1.2.3-ABC123DEF',
  '1.2.3-abc123deg',
  '1.2.3-abc123def-extra',
])('it rejects a malformed beta version %s', (version) => {
  const manifest = buildMockManifest(version, 'PoE1');

  expect(parseManifest(manifest.xml)).toBeNull();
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
  ['-PoE2', '-unknown'],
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

test.each([
  ['raw.githubusercontent.com', 'example.com'],
  ['PathOfBuilding-PoE2', 'PathOfBuilding-PoE2-copy'],
  ['part="default"', 'part="program"'],
  [
    '<Source',
    '<Source part="default" url="https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/{branch}/"/><Source',
  ],
  [
    '<File',
    '<Source part="tree" url="https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding/{branch}/src/"/><File',
  ],
])('it rejects an ambiguous or unofficial source with %s replaced by %s', (before, after) => {
  const manifest = buildMockManifest();

  expect(parseManifest(manifest.xml.replace(before, after))).toBeNull();
});

test('it recognizes a PoE1 release from before the Foulborn map', () => {
  const manifest = buildMockManifest('2.50.0', 'PoE1');

  const xml = manifest.xml.replace(
    `<File sha1="${manifest.hash}" name="Data/ModFoulbornMap.jsonc"/>`,
    '',
  );

  expect(parseManifest(xml)?.game).toBe('PoE1');
});

test('it keeps only stock PoE1 archives apart from startup files', () => {
  const manifest = buildMockManifest('2.69.1', 'PoE1');

  const entries = [
    'LethalPride.zip',
    'GloriousVanity.zip.part0',
    'LethalPride.bin',
    'Other.zip',
    '../LethalPride.zip',
  ]
    .map((name) => `<File name="Data/TimelessJewelData/${name}" sha1="${manifest.hash}"/>`)
    .join('');

  expect(
    parseManifest(manifest.xml.replace('</PoBVersion>', `${entries}</PoBVersion>`)),
  ).toStrictEqual({
    game: 'PoE1',
    version: '2.69.1',
    files: new Map(manifest.names.map((name) => [name, manifest.hash])),
    jewels: new Map([
      ['Data/TimelessJewelData/LethalPride.zip', manifest.hash],
      ['Data/TimelessJewelData/GloriousVanity.zip.part0', manifest.hash],
    ]),
  });
});

test('it never authorizes jewel tables from a PoE2 manifest', () => {
  const manifest = buildMockManifest();
  const entry = `<File name="Data/TimelessJewelData/LethalPride.zip" sha1="${manifest.hash}"/>`;

  expect(
    parseManifest(manifest.xml.replace('</PoBVersion>', `${entry}</PoBVersion>`))?.jewels,
  ).toStrictEqual(new Map());
});

test.each(['', 'sha1="invalid"'])('it isolates a bad optional jewel hash %s', (attribute) => {
  const manifest = buildMockManifest('2.67.2-a69391d6d', 'PoE1');
  const path = 'Data/TimelessJewelData/LethalPride.zip';
  const entry = `<File name="${path}" ${attribute}/>`;

  expect(
    parseManifest(manifest.xml.replace('</PoBVersion>', `${entry}</PoBVersion>`)),
  ).toStrictEqual({
    game: 'PoE1',
    version: '2.67.2-a69391d6d',
    files: new Map(manifest.names.map((name) => [name, manifest.hash])),
    jewels: new Map([[path, null]]),
  });
});
