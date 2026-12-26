import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { $ } from 'bun';

export async function checkPortable(parent: string) {
  const folder = join(parent, 'Path of Building Community (PoE2)');
  const archive = 'dist/portable.zip';

  const hash = new Bun.CryptoHasher('sha256');

  for await (const chunk of Bun.file(archive).stream()) {
    hash.update(chunk);
  }

  assert.equal(
    hash.digest('hex'),
    'c16c5187a75c4ebab14875ec69bd3e67941423b14cc9077f838d424d90a71d60',
  );

  await mkdir(folder);

  if (process.platform === 'win32') {
    await $`tar -xf ${archive} -C ${folder}`;

    return folder;
  }

  await $`unzip -q ${archive} -d ${folder}`;

  return folder;
}
