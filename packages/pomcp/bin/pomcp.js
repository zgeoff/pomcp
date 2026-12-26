#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const name = `@zgeoff/pomcp-${process.platform}-${process.arch}`;
function fail() {
  process.stderr.write(
    `Cannot start ${name}. Reinstall with optional dependencies on Linux or Windows x64.\n`,
  );
  process.exitCode = 1;
}
try {
  const url = import.meta.resolve(`${name}/package.json`);
  const folder = dirname(fileURLToPath(url));
  const file = process.platform === 'win32' ? 'pomcp.exe' : 'pomcp';
  const child = spawn(join(folder, file), process.argv.slice(2), { stdio: 'inherit' });
  process.once('SIGINT', () => {
    child.kill('SIGINT');
  });
  process.once('SIGTERM', () => {
    child.kill('SIGTERM');
  });
  child.once('error', fail);
  child.once('exit', (status) => {
    process.exitCode = status ?? 1;
  });
} catch {
  fail();
}
