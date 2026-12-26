#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const name = `@zgeoff/pomcp-${process.platform}-${process.arch}`;

try {
  const folder = dirname(fileURLToPath(import.meta.resolve(`${name}/package.json`)));
  const file = process.platform === 'win32' ? 'pomcp.exe' : 'pomcp';
  const result = spawnSync(join(folder, file), process.argv.slice(2), { stdio: 'inherit' });
  if (result.error) {
    throw result.error;
  }
  process.exitCode = result.status ?? 1;
} catch {
  process.stderr.write(
    `Cannot start ${name}. Reinstall with optional dependencies on Linux or Windows x64.\n`,
  );
  process.exitCode = 1;
}
