import assert from 'node:assert/strict';
import { $ } from 'bun';
import { version } from '../../packages/pomcp/package.json';

const packed: unknown = JSON.parse(process.env['PACKED'] ?? '[]');

assert.ok(Array.isArray(packed) && packed.length > 0);

const entries: readonly unknown[] = packed;

for (const entry of entries) {
  assert.ok(typeof entry === 'object' && entry !== null);
  assert.ok('name' in entry && typeof entry.name === 'string');
  assert.ok('integrity' in entry && typeof entry.integrity === 'string');

  const specifier = `${entry.name}@${version}`;

  const published = await $`npm view ${specifier} dist.integrity`.text();

  assert.equal(published.trim(), entry.integrity, `Check the npm tarball for ${specifier}`);
}
