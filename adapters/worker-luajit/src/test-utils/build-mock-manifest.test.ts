import { expect, test } from 'bun:test';
import { parseManifest } from '../installation/parse-manifest.ts';
import { buildMockManifest } from './build-mock-manifest.ts';

test('it builds a release manifest with the supplied version and source hashes', () => {
  const manifest = buildMockManifest('3.2.1');

  expect(parseManifest(manifest.xml)).toStrictEqual({
    game: 'PoE2',
    version: '3.2.1',
    jewels: new Map(),
    files: new Map(manifest.names.map((name) => [name, Bun.SHA1.hash('return true\r\n', 'hex')])),
  });
});

test('it builds a default PoE2 manifest', () => {
  const manifest = buildMockManifest();

  expect(parseManifest(manifest.xml)).toStrictEqual({
    game: 'PoE2',
    version: '1.2.3',
    jewels: new Map(),
    files: new Map(manifest.names.map((name) => [name, manifest.hash])),
  });
});

test('it includes the PoE1 data file in the manifest', () => {
  const manifest = buildMockManifest('2.69.1', 'PoE1');

  expect(parseManifest(manifest.xml)).toStrictEqual({
    game: 'PoE1',
    version: '2.69.1',
    jewels: new Map(),
    files: new Map(manifest.names.map((name) => [name, manifest.hash])),
  });
});
