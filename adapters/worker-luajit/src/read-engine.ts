import { deflateRawSync, inflateRawSync } from 'node:zlib';
import type { Refusal } from '@pomcp/session';
import headless from '../lua/headless.lua' with { type: 'text' };
import { readManifest } from './installation/read-manifest.ts';
import { readSource } from './installation/read-source.ts';
import type { Installation } from './types.ts';

export function readEngine(installation: Installation) {
  const folder = installation.path;
  const game = installation.game;
  const parsed = readManifest(folder, installation.reason);

  if (parsed.kind === 'refused') {
    return parsed;
  }

  if (parsed.game !== game) {
    return refuse(
      `Expected ${game} in ${folder}. Restore that installation or restart pomcp with POMCP_POB_DIR.`,
    );
  }

  const manifest = parsed.manifest;

  try {
    const trees = new Map<string, () => Buffer>();

    const chunks: Buffer[] = [];

    // PoE1 v2.69.1 needs 197 MiB for all 43 tree versions and the shared data.
    let remaining = (parsed.game === 'PoE1' ? 256 : 96) * 1024 * 1024;

    const add = (name: string, data: Buffer) => {
      // Keeping all tree sources in Lua leaves too little room for the jewel tables.
      if (game === 'PoE1' && name.startsWith('src/TreeData/')) {
        trees.set(name, makeTreeReader(data));
        chunks.push(Buffer.from(`tree ${name}\n`));
      } else {
        chunks.push(Buffer.from(`${data.length} ${name}\n`), data);
      }

      remaining -= data.length;
    };

    add('manifest.xml', manifest);
    add('src/HeadlessWrapper.lua', Buffer.from(headless));

    for (const [name, hash] of parsed.files) {
      const data = readSource(folder, name, remaining);

      if (!data || !hasChecksum(data, hash)) {
        return refuse(
          `Cannot verify ${name} in ${folder} (PoB ${parsed.version}). Finish the PoB update or repair the installation, then retry.`,
        );
      }

      const location = name.startsWith('lua/') ? `runtime/${name}` : `src/${name}`;

      add(location, data);
    }

    if (readSource(folder, 'manifest.xml', manifest.length)?.equals(manifest) !== true) {
      return refuse('PoB changed during startup. Finish the update and retry.');
    }

    chunks.push(Buffer.from('end\n'));

    return {
      kind: 'ready' as const,
      version: parsed.version,
      sources: chunks,
      jewels: parsed.jewels,
      trees,
    };
  } catch {
    return refuse(
      `Cannot read ${game} files in ${folder}. Finish the PoB update or repair the installation.`,
    );
  }
}

function refuse(message: string): Refusal {
  return { kind: 'refused', message };
}

function makeTreeReader(data: Buffer) {
  const maxOutputLength = data.length;
  const snapshot = deflateRawSync(data, { level: 1 });

  return () => inflateRawSync(snapshot, { maxOutputLength });
}

function hasChecksum(data: Buffer, hash: string) {
  // PoB's updater accepts LF downloads against the CRLF release manifest.
  return (
    Bun.SHA1.hash(data, 'hex') === hash ||
    Bun.SHA1.hash(
      Buffer.from(data.toString('latin1').replaceAll('\n', '\r\n'), 'latin1'),
      'hex',
    ) === hash
  );
}
