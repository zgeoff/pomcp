import { lstatSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Refusal } from '@pomcp/session';
import headless from '../lua/headless.lua' with { type: 'text' };
import { isInstallationPath } from './is-installation-path.ts';
import { parseManifest } from './parse-manifest.ts';
import type { Installation } from './types.ts';

const guidance =
  'Install Path of Building Community (PoE2) or set POMCP_POB_DIR to its absolute local folder containing manifest.xml.';

export function readEngine(installation: Installation) {
  const path = installation.path;
  const reason = installation.reason;

  if (path === undefined || !isInstallationPath(path, process.platform)) {
    const message = path === undefined ? guidance : `Invalid ${reason} path. ${guidance}`;

    return refuse(message);
  }

  const folder = resolve(path);

  try {
    const manifest = readFile(folder, 'manifest.xml', 2 * 1024 * 1024);
    const parsed = parseManifest(manifest?.toString('utf8') ?? '');

    if (manifest === null || parsed === null) {
      return refuse(`Invalid PoB2 manifest in ${folder} (${reason}). ${guidance}`);
    }

    const chunks: Buffer[] = [];
    let remaining = 96 * 1024 * 1024;

    const add = (name: string, data: Buffer) => {
      chunks.push(Buffer.from(`${data.length} ${name}\n`), data);

      remaining -= data.length;
    };

    add('manifest.xml', manifest);
    add('src/HeadlessWrapper.lua', Buffer.from(headless));

    for (const [name, hash] of parsed.files) {
      const data = readFile(folder, name, remaining);

      if (!data || !hasChecksum(data, hash)) {
        return refuse(
          `Cannot verify ${name} in ${folder} (PoB ${parsed.version}). Finish the PoB update or repair the installation, then retry.`,
        );
      }

      const location = name.startsWith('lua/') ? `runtime/${name}` : `src/${name}`;

      add(location, data);
    }

    if (readFile(folder, 'manifest.xml', manifest.length)?.equals(manifest) !== true) {
      return refuse('PoB changed during startup. Finish the update and retry.');
    }

    chunks.push(Buffer.from('end\n'));

    return { kind: 'ready' as const, version: parsed.version, sources: Buffer.concat(chunks) };
  } catch {
    return refuse(`Cannot read PoB2 in ${folder} (${reason}). Finish any update. ${guidance}`);
  }
}

function refuse(message: string): Refusal {
  return { kind: 'refused', message };
}

function readFile(folder: string, name: string, limit: number) {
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
