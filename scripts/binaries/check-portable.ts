import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { $ } from 'bun';
import type { Release } from './types.ts';

export async function checkPortable(parent: string, release: Release) {
  const folder = join(parent, release.folder);
  const archive = release.archive;

  const hash = new Bun.CryptoHasher('sha256');

  for await (const chunk of Bun.file(archive).stream()) {
    hash.update(chunk);
  }

  assert.equal(hash.digest('hex'), release.checksum);

  await mkdir(folder);

  if (process.platform === 'win32') {
    await $`tar -xf ${archive} -C ${folder}`;

    return folder;
  }

  await $`unzip -q ${archive} -d ${folder}`;

  return folder;
}
