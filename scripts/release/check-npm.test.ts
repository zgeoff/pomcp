import { expect, mock, test } from 'bun:test';
import { join } from 'node:path';
import { createStubBin } from '@zgeoff/testing/bin';
import { createTempDir } from '@zgeoff/testing/fs';
import { $ } from 'bun';
import { version } from '../../packages/pomcp/package.json';
import { checkNPM } from './check-npm.ts';

function setupTest() {
  const path = createTempDir('check-npm').path;
  const sleep = mock<(delayMs: number) => Promise<void>>(() => Promise.resolve());

  return { path, npm: join(path, 'npm'), sleep, writeStderr: mock() };
}

test('it checks the launcher tarball at the exact release version with fresh metadata', async () => {
  const ctx = setupTest();
  const packed = [{ name: '@zgeoff/pomcp', integrity: 'sha512-tested' }];

  const npm = createStubBin(ctx.path, 'npm', {
    answers: [{ args: [], stdout: 'sha512-tested\n' }],
  });

  await $`${process.execPath} scripts/release/check-npm.ts`.env({
    PATH: ctx.path,
    PACKED: JSON.stringify(packed),
  });

  expect(npm.readCalls().map((call) => call.argv)).toStrictEqual([
    [
      'view',
      `@zgeoff/pomcp@${version}`,
      'dist.integrity',
      '--fetch-retries=0',
      '--logs-max=0',
      '--cache',
      expect.any(String),
    ],
  ]);
});

test('it shares the delay between native packages and retries only those still missing', async () => {
  const ctx = setupTest();
  const linux = { name: '@zgeoff/pomcp-linux-x64', integrity: 'sha512-linux' };
  const windows = { name: '@zgeoff/pomcp-win32-x64', integrity: 'sha512-windows' };

  const missing = {
    args: [],
    exitCode: 1,
    stderr: `npm error code E404\nnpm error 404 No match found for version ${version}\n`,
  };

  const npm = createStubBin(ctx.path, 'npm', {
    answers: [
      missing,
      missing,
      { args: [], stdout: linux.integrity },
      missing,
      { args: [], stdout: windows.integrity },
    ],
  });

  await checkNPM([linux, windows], ctx);

  expect(npm.readCalls().map((call) => call.argv[1])).toStrictEqual([
    `${linux.name}@${version}`,
    `${windows.name}@${version}`,
    `${linux.name}@${version}`,
    `${windows.name}@${version}`,
    `${windows.name}@${version}`,
  ]);

  expect(ctx.sleep.mock.calls).toStrictEqual([[30_000], [30_000]]);
});

test('it stops after eleven misses and preserves the last npm error', async () => {
  const ctx = setupTest();
  const packed = [{ name: '@zgeoff/pomcp', integrity: 'sha512-tested' }];
  const stderr = `npm error code E404\nnpm error 404 No match found for version ${version}\n`;
  const npm = createStubBin(ctx.path, 'npm', { answers: [{ args: [], exitCode: 1, stderr }] });

  await expect(checkNPM(packed, ctx)).rejects.toThrow(
    `@zgeoff/pomcp@${version} (attempt 11/11) exit code 1\n${stderr.trim()}`,
  );

  const caches = npm.readCalls().map((call) => call.argv.at(-1));

  expect(caches).toHaveLength(11);
  expect(new Set(caches).size).toBe(11);
  expect(ctx.sleep).toHaveBeenCalledTimes(10);
});

test.each([
  ['missing package', 'npm error code E404\nnpm error 404 Not Found'],
  [
    'different version',
    `npm error code E404\nnpm error 404 No match found for version ${version}0`,
  ],
  ['authentication failure', 'npm error code E401\nnpm error Incorrect password'],
  ['network error', 'npm error code ECONNRESET'],
  ['missing error code', `npm error 404 No match found for version ${version}`],
] as const)('it fails immediately on %s', async (_, stderr) => {
  const ctx = setupTest();
  const packed = [{ name: '@zgeoff/pomcp', integrity: 'sha512-tested' }];
  const npm = createStubBin(ctx.path, 'npm', { answers: [{ args: [], exitCode: 1, stderr }] });

  await expect(checkNPM(packed, ctx)).rejects.toThrow(stderr);

  expect(npm.readCalls()).toHaveLength(1);
  expect(ctx.sleep).not.toHaveBeenCalled();
});

test('it rejects a different integrity as soon as the version appears', async () => {
  const ctx = setupTest();
  const packed = [{ name: '@zgeoff/pomcp', integrity: 'sha512-tested' }];
  const stderr = `npm error code E404\nnpm error 404 No match found for version ${version}\n`;

  const npm = createStubBin(ctx.path, 'npm', {
    answers: [
      { args: [], exitCode: 1, stderr },
      { args: [], stdout: 'sha512-Tested' },
    ],
  });

  await expect(checkNPM(packed, ctx)).rejects.toThrow(
    `Check the npm tarball for @zgeoff/pomcp@${version}`,
  );

  expect(npm.readCalls()).toHaveLength(2);
  expect(ctx.sleep).toHaveBeenCalledTimes(1);
});
