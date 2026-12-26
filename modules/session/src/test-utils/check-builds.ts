import assert from 'node:assert/strict';
import type { Builds } from '../types.ts';

export async function checkBuilds(builds: Builds) {
  const inventory = await builds.list();

  assert.deepEqual(inventory, ['Sample']);

  const saved = await builds.open('Sample');

  assert.ok(saved.kind === 'saved');
  assert.deepEqual(builds.read(saved.name), saved);
  assert.equal(builds.decode(saved.xml), saved.xml);
  assert.equal(typeof builds.propose(saved, 'First', saved.xml), 'string');
  assert.equal(typeof builds.propose(saved, 'First', saved.xml), 'object');

  const after = await builds.list();

  assert.deepEqual(after, inventory);
  assert.deepEqual(builds.read(saved.name), saved);
}
