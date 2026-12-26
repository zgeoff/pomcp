import { lstatSync, readFileSync } from 'node:fs';
import { engineHash } from './constants.ts';

export function readEngine(path: string) {
  const file = lstatSync(path, { throwIfNoEntry: false });

  if (file?.isFile() !== true || file.size > 64 * 1024 * 1024) {
    return null;
  }

  const data = readFileSync(path);

  return Bun.SHA256.hash(data, 'hex') === engineHash ? data : null;
}
