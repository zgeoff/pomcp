import { expect, test } from 'bun:test';
import { chmod, mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createStubBin, runBashScript } from '@zgeoff/testing/bin';
import { createTempDir } from '@zgeoff/testing/fs';
import { $ } from 'bun';

async function setupTest() {
  const tempDirectory = createTempDir('pomcp install-').path;
  const stubDirectory = join(tempDirectory, 'bin');
  const local = join(tempDirectory, 'home', '.local');
  const directory = join(local, 'pomcp');
  const archive = 'pomcp-v0.1.0-linux-x64.tar.gz';
  const releases = 'https://github.com/zgeoff/pomcp/releases';
  const url = `${releases}/download/%40zgeoff/pomcp%400.1.0`;

  createStubBin(stubDirectory, 'curl', {
    script: `#!/bin/sh
case "$2" in
  -o) printf '%s' '${releases}/tag/%40zgeoff%2Fpomcp%400.1.0' ;;
  '${url}/SHA256SUMS') cp SHA256SUMS "$4" ;;
  '${url}/${archive}') cp '${archive}' "$4" ;;
  *) exit 22 ;;
esac`,
  });

  const executable = join(tempDirectory, 'pomcp');

  await writeFile(executable, '#!/bin/sh\necho "$@"\nexit "$STATUS"\n');
  await chmod(executable, 0o755);

  await $`touch pomcp-worker LICENSE THIRD-PARTY.txt`.cwd(tempDirectory);
  await $`tar -czf ${archive} pomcp pomcp-worker LICENSE THIRD-PARTY.txt`.cwd(tempDirectory);
  await $`sha256sum ${archive} > SHA256SUMS`.cwd(tempDirectory);

  const install = (status = 0) =>
    runBashScript({
      script: join(import.meta.dir, 'install.sh'),
      args: [],
      tempDirectory,
      stubDirectory,
      commands: [
        'uname',
        'grep',
        'sed',
        'mkdir',
        'mktemp',
        'cp',
        'awk',
        'sha256sum',
        'tar',
        'gzip',
        'find',
        'mv',
        'rm',
      ],
      env: { STATUS: String(status) },
    });

  return {
    install,
    stubDirectory,
    local,
    directory,
    archive: join(tempDirectory, archive),
    sums: join(tempDirectory, 'SHA256SUMS'),
  };
}

test('it installs both executables and notices after running setup', async () => {
  const ctx = await setupTest();
  const result = await ctx.install();

  expect(result).toStrictEqual({
    exitCode: 0,
    stdout: `Downloading pomcp-v0.1.0-linux-x64.tar.gz
doctor --setup --human
Installed @zgeoff/pomcp@0.1.0 to ${ctx.directory}/pomcp
For this shell, run:
export PATH="$HOME/.local/pomcp:$PATH"
`,
    stderr: '',
  });

  const files = await readdir(ctx.directory);

  expect(files.toSorted()).toStrictEqual([
    '.pomcp-install',
    'LICENSE',
    'THIRD-PARTY.txt',
    'pomcp',
    'pomcp-worker',
  ]);
});

test('it rejects an unsupported architecture before downloading', async () => {
  const ctx = await setupTest();

  createStubBin(ctx.stubDirectory, 'uname', {
    answers: [
      { args: ['-s'], stdout: 'Linux' },
      { args: ['-m'], stdout: 'aarch64' },
    ],
  });

  const result = await ctx.install();

  expect(result).toStrictEqual({
    exitCode: 1,
    stdout: '',
    stderr: expect.stringContaining('unsupported target Linux aarch64'),
  });
});

test('it rejects a checksum for a similarly named archive', async () => {
  const ctx = await setupTest();
  const sums = await Bun.file(ctx.sums).text();

  await writeFile(ctx.sums, `${sums.trimEnd()}.bak\n`);

  const result = await ctx.install();

  expect(result).toStrictEqual({
    exitCode: 1,
    stdout: expect.stringContaining('Downloading'),
    stderr: expect.stringContaining('expected one entry'),
  });

  const remaining = await readdir(ctx.local);

  expect(remaining).toStrictEqual([]);
});

test('it rejects a corrupt download before extraction', async () => {
  const ctx = await setupTest();

  await writeFile(ctx.archive, 'truncated');

  const result = await ctx.install();

  expect(result).toStrictEqual({
    exitCode: 1,
    stdout: expect.stringContaining('Downloading'),
    stderr: expect.stringContaining('does not match SHA256SUMS'),
  });

  const remaining = await readdir(ctx.local);

  expect(remaining).toStrictEqual([]);
});

test('it leaves an unrelated installation alone', async () => {
  const ctx = await setupTest();

  await mkdir(ctx.directory, { recursive: true });

  const file = join(ctx.directory, 'LICENSE');

  await writeFile(file, 'mine');

  const result = await ctx.install();

  expect(result).toStrictEqual({
    exitCode: 1,
    stdout: expect.any(String),
    stderr: expect.stringContaining('aside before installing'),
  });

  const content = await Bun.file(file).text();

  expect(content).toBe('mine');
});

test('it keeps the existing install when setup fails during an update', async () => {
  const ctx = await setupTest();

  await ctx.install();

  const file = join(ctx.directory, 'pomcp');

  await writeFile(file, 'previous version');

  const result = await ctx.install(1);

  expect(result).toStrictEqual({
    exitCode: 1,
    stdout: expect.stringContaining('doctor --setup'),
    stderr: expect.stringContaining('setup failed'),
  });

  const content = await Bun.file(file).text();

  expect(content).toBe('previous version');

  const remaining = await readdir(ctx.local);

  expect(remaining).toStrictEqual(['pomcp']);
});

test('it restores the previous install when the final rename fails', async () => {
  const ctx = await setupTest();

  await ctx.install();

  const file = join(ctx.directory, 'pomcp');

  await writeFile(file, 'previous version');

  createStubBin(ctx.stubDirectory, 'mv', {
    script: `#!/bin/sh
case "$2" in
  */bin) exit 1 ;;
  *) exec /bin/mv "$@" ;;
esac`,
  });

  const result = await ctx.install();

  expect(result).toStrictEqual({
    exitCode: 1,
    stdout: expect.stringContaining('doctor --setup'),
    stderr: expect.stringContaining('cannot install'),
  });

  const content = await Bun.file(file).text();

  expect(content).toBe('previous version');

  const remaining = await readdir(ctx.local);

  expect(remaining).toStrictEqual(['pomcp']);
});
