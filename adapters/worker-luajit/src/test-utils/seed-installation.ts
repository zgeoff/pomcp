import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { buildMockManifest } from './build-mock-manifest.ts';

// PoB's updater can leave LF source files alongside a manifest with CRLF hashes.
export function seedInstallation(folder: string, version: string) {
  const manifest = buildMockManifest(version);

  for (const name of manifest.names) {
    const path = join(folder, name);

    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, 'return true\n');
  }

  writeFileSync(join(folder, 'manifest.xml'), manifest.xml);
}
