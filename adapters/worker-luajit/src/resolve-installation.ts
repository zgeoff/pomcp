import { lstatSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Refusal } from '@pomcp/session';
import { readManifest } from './installation/read-manifest.ts';
import { isInstallationPath } from './is-installation-path.ts';
import type { Installation } from './types.ts';

const guidance = 'Set POMCP_POB_DIR to the absolute local PoB folder containing manifest.xml.';

export function resolveInstallation(
  override: string | undefined,
  appData: string | undefined,
): Installation | Refusal {
  if (override !== undefined) {
    return readInstallation(override, 'POMCP_POB_DIR');
  }

  if (appData !== undefined && isInstallationPath(appData, process.platform)) {
    const first = join(appData, 'Path of Building Community');
    const second = join(appData, 'Path of Building Community (PoE2)');

    try {
      const paths = [first, second].filter(
        (path) => lstatSync(path, { throwIfNoEntry: false })?.isFile() === false,
      );

      if (paths.length > 1) {
        return {
          kind: 'refused',
          message: `Found both PoB folders. ${guidance} Choose ${first} or ${second}.`,
        };
      }

      if (paths[0] !== undefined) {
        return readInstallation(paths[0], 'Windows default');
      }
    } catch {
      return { kind: 'refused', message: `Cannot check the default PoB folders. ${guidance}` };
    }
  }

  return {
    kind: 'refused',
    message: `Install Path of Building Community for PoE1 or PoE2. ${guidance}`,
  };
}

function readInstallation(folder: string, reason: Installation['reason']): Installation | Refusal {
  if (!isInstallationPath(folder, process.platform)) {
    return { kind: 'refused', message: `Invalid ${reason} path. ${guidance}` };
  }

  const path = resolve(folder);
  const parsed = readManifest(path, reason);

  return parsed.kind === 'refused' ? parsed : { kind: 'selected', path, reason, game: parsed.game };
}
