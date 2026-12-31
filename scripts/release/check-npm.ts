import assert from 'node:assert/strict';
import { mkdtempDisposableSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { version } from '../../packages/pomcp/package.json';

const attempts = 11;
const delayMs = 30_000;
const lookupTimeoutMs = 10_000;

interface Dependencies {
  npm: string;
  writeStderr: (message: string) => void;
  sleep: (delayMs: number) => Promise<void>;
}

export async function checkNPM(packed: unknown, dependencies: Dependencies) {
  assert.ok(Array.isArray(packed) && packed.length > 0);

  let pending = packed.map((entry: unknown) => parsePackage(entry));

  for (let attempt = 1; pending.length > 0; attempt += 1) {
    const missing = [];

    for (const entry of pending) {
      const published = readIntegrity(dependencies, entry.specifier, attempt);

      if (published === null) {
        missing.push(entry);
      } else {
        assert.equal(published, entry.integrity, `Check the npm tarball for ${entry.specifier}`);
      }
    }

    pending = missing;

    if (pending.length > 0) {
      await dependencies.sleep(delayMs);
    }
  }
}

function parsePackage(entry: unknown) {
  assert.ok(typeof entry === 'object' && entry !== null);
  assert.ok('name' in entry && typeof entry.name === 'string');
  assert.ok('integrity' in entry && typeof entry.integrity === 'string');

  return { specifier: `${entry.name}@${version}`, integrity: entry.integrity };
}

function readIntegrity(dependencies: Dependencies, specifier: string, attempt: number) {
  // npm can serve stale metadata when an online revalidation fails.
  using cache = mkdtempDisposableSync(join(tmpdir(), 'pomcp-npm-'));

  const result = Bun.spawnSync(
    [
      dependencies.npm,
      'view',
      specifier,
      'dist.integrity',
      '--fetch-retries=0',
      '--logs-max=0',
      '--cache',
      cache.path,
    ],
    { timeout: lookupTimeoutMs, killSignal: 'SIGKILL' },
  );

  if (result.success) {
    return result.stdout.toString().trim();
  }

  const stderr = result.stderr.toString().trim();
  const context = `npm view ${specifier} (attempt ${attempt}/${attempts})`;

  if (shouldRetry(result.exitCode, stderr, attempt)) {
    dependencies.writeStderr(`${context} missing from npm, retrying in ${delayMs / 1000}s`);

    return null;
  }

  const reason =
    result.exitedDueToTimeout === true
      ? `timed out after ${lookupTimeoutMs}ms`
      : (result.signalCode ?? `exit code ${result.exitCode}`);

  throw new Error(`${context} ${reason}\n${stderr}`);
}

function shouldRetry(exitCode: number | null, stderr: string, attempt: number) {
  const lines = stderr.split(/\r?\n/u);

  return (
    exitCode === 1 &&
    attempt < attempts &&
    lines.includes('npm error code E404') &&
    lines.includes(`npm error 404 No match found for version ${version}`)
  );
}

if (import.meta.main) {
  await checkNPM(JSON.parse(process.env['PACKED'] ?? '[]'), {
    npm: 'npm',
    sleep: Bun.sleep,
    writeStderr: console.error,
  });
}
