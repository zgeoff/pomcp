import { lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function readSource(folder: string, name: string, limit: number) {
  const parts = name.split('/');
  const file = parts.pop();
  let directory = folder;

  for (const part of parts) {
    if (!lstatSync(directory).isDirectory()) {
      return null;
    }

    directory = join(directory, part);
  }

  if (file === undefined || !lstatSync(directory).isDirectory()) {
    return null;
  }

  const path = join(directory, file);
  const info = lstatSync(path);

  if (!info.isFile() || info.nlink !== 1 || info.size > limit) {
    return null;
  }

  const bytes = readFileSync(path);

  return bytes.length === info.size ? bytes : null;
}
