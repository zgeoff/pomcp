import { expect, test } from 'bun:test';
import { parseManifest } from '../parse-manifest.ts';
import { buildMockManifest } from './build-mock-manifest.ts';

test('it builds a release manifest with the supplied version and source hashes', () => {
  const manifest = buildMockManifest('3.2.1');

  expect(parseManifest(manifest.xml)).toStrictEqual({
    version: '3.2.1',
    files: new Map(manifest.names.map((name) => [name, Bun.SHA1.hash('return true\r\n', 'hex')])),
  });
});
