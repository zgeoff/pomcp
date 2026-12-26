import { link, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Unzip, UnzipInflate } from 'fflate';
import { archiveHash, revision } from './constants.ts';
import { readEngine } from './read-engine.ts';

export async function installEngine(path: string, download: typeof fetch, archive?: string) {
  if (readEngine(path)) {
    return;
  }

  await mkdir(dirname(path), { recursive: true });

  const folder = await mkdtemp(join(dirname(path), '.setup-'));

  try {
    const zip = archive ?? join(folder, 'pob.zip');

    if (archive === undefined) {
      const response = await download(
        `https://codeload.github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/zip/${revision}`,
        { signal: AbortSignal.timeout(600_000) },
      );

      if (!response.ok) {
        throw new Error('PoB download failed.');
      }

      await Bun.write(zip, response);
    }

    const hash = new Bun.CryptoHasher('sha256');

    for await (const chunk of Bun.file(zip).stream()) {
      hash.update(chunk);
    }

    if (hash.digest('hex') !== archiveHash) {
      throw new Error('PoB archive checksum mismatch.');
    }

    const staged = join(folder, 'engine');

    const sources = await extractSources(zip);

    await writeFile(staged, sources, { flag: 'wx', mode: 0o600 });

    if (!readEngine(staged)) {
      throw new Error('PoB source checksum mismatch.');
    }

    try {
      await link(staged, path);
    } catch (error) {
      if (!readEngine(path)) {
        throw error;
      }
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

async function extractSources(zip: string) {
  const pieces: Uint8Array[] = [];

  const unpack = new Unzip((file) => {
    const path = file.name.slice(file.name.indexOf('/') + 1);

    if (!/^(?:(?:src|runtime\/lua|spec)\/.*\.lua|manifest\.xml|LICENSE\.md)$/u.test(path)) {
      return;
    }

    pieces.push(Buffer.from(`${String(file.originalSize)} ${path}\n`));

    file.ondata = (error, chunk) => {
      if (error) {
        throw error;
      }

      pieces.push(chunk);
    };

    file.start();
  });

  unpack.register(UnzipInflate);

  for await (const chunk of Bun.file(zip).stream()) {
    unpack.push(chunk);
  }

  unpack.push(new Uint8Array(), true);
  pieces.push(Buffer.from('end\n'));

  return Buffer.concat(pieces);
}
