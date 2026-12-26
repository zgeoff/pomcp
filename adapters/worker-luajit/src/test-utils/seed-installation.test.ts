import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTempDir } from '@zgeoff/testing/fs';
import { buildMockManifest } from './build-mock-manifest.ts';
import { seedInstallation } from './seed-installation.ts';

function setupTest() {
  return { folder: createTempDir('pomcp-seed-').path };
}

test('it writes the flat installation with LF sources and the requested version', () => {
  const ctx = setupTest();
  const manifest = buildMockManifest('1.5.1');

  seedInstallation(ctx.folder, '1.5.1');

  expect({
    xml: readFileSync(join(ctx.folder, 'manifest.xml'), 'utf8'),
    sources: manifest.names.map((name) => readFileSync(join(ctx.folder, name), 'utf8')),
  }).toStrictEqual({ xml: manifest.xml, sources: manifest.names.map(() => 'return true\n') });
});

test('it writes the PoE1 manifest and foulborn data', () => {
  const ctx = setupTest();

  seedInstallation(ctx.folder, '2.69.1', 'PoE1');

  expect({
    xml: readFileSync(join(ctx.folder, 'manifest.xml'), 'utf8'),
    data: readFileSync(join(ctx.folder, 'Data/ModFoulbornMap.jsonc'), 'utf8'),
  }).toStrictEqual({
    xml: buildMockManifest('2.69.1', 'PoE1').xml,
    data: 'return true\n',
  });
});
