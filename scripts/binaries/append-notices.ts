import { appendFile, readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

export async function appendNotices(folder: string, inputs: string[]) {
  const packages = new Map<string, string>();

  for (const input of inputs) {
    const match = /^(?<path>.*node_modules\/(?<name>(?:@[^/]+\/)?[^/]+))\//u.exec(
      input.replaceAll('\\', '/'),
    );

    const name = match?.groups?.['name'];
    const path = match?.groups?.['path'];

    if (name !== undefined && path !== undefined) {
      packages.set(name, path);
    }
  }

  const notices = join(import.meta.dir, 'notices');

  const contents = [
    await readFile(join(notices, 'bun.txt'), 'utf8'),
    await readFile(join(notices, 'pob.txt'), 'utf8'),
  ];

  for (const [name, path] of packages) {
    contents.push(name);

    if (name === 'saxes') {
      const text = await readFile(join(notices, 'saxes.txt'), 'utf8');

      contents.push(text);
      continue;
    }

    const files = await readdir(path);

    const license = files.find((file) => /^licen[cs]e$/iu.test(file));

    if (license === undefined) {
      throw new Error(`Missing distribution notice for ${name}`);
    }

    const notice = await readFile(join(path, license), 'utf8');

    contents.push(notice);
  }

  await appendFile(join(folder, 'THIRD-PARTY.txt'), contents.join('\n\n'));
}
