import type { Refusal } from '@pomcp/session';
import type { Installation } from '../types.ts';
import { parseManifest } from './parse-manifest.ts';
import { readSource } from './read-source.ts';

export function readManifest(folder: string, reason: Installation['reason']) {
  const failure: Refusal = {
    kind: 'refused',
    message: `Cannot verify manifest.xml in ${folder} (${reason}). Repair PoB or set POMCP_POB_DIR to a local PoE1 or PoE2 installation.`,
  };

  try {
    const manifest = readSource(folder, 'manifest.xml', 2 * 1024 * 1024);
    const parsed = parseManifest(manifest?.toString('utf8') ?? '');

    return manifest && parsed ? { kind: 'verified' as const, manifest, ...parsed } : failure;
  } catch {
    return failure;
  }
}
