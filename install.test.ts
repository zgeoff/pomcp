import { expect, test } from 'bun:test';
import { chmod, cp, mkdir, readdir, rename, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createStubBin, runBashScript } from '@zgeoff/testing/bin';
import { createTempDir } from '@zgeoff/testing/fs';
import { $ } from 'bun';

async function setupTest() {
  const tempDirectory = createTempDir('pomcp install-').path;
  const stubDirectory = join(tempDirectory, 'bin');
  const local = join(tempDirectory, 'home', '.local');
  const directory = join(local, 'pomcp');
  const archive = 'pomcp-v0.2.0-linux-x64.tar.gz';
  const releases = 'https://github.com/zgeoff/pomcp/releases';
  const url = `${releases}/download/%40zgeoff/pomcp%40`;

  createStubBin(stubDirectory, 'curl', {
    script: `#!/bin/sh
case "$2" in
  -o) printf '%s' "${releases}/tag/%40zgeoff%2Fpomcp%40$VERSION" ;;
  "${url}$VERSION/SHA256SUMS") sed -E "s/^(.{64})  pomcp-v0[.]2[.]0-/\\1  pomcp-v$VERSION-/" SHA256SUMS >"$4" ;;
  "${url}$VERSION/pomcp-v$VERSION-linux-x64.tar.gz") cp '${archive}' "$4" ;;
  *) exit 22 ;;
esac`,
  });

  const executable = join(tempDirectory, 'pomcp');

  await writeFile(
    executable,
    '#!/bin/sh\necho "$@"\nif [ "$1" = doctor ]; then exit "$STATUS"; fi\n',
  );

  await chmod(executable, 0o755);

  await $`touch pomcp-worker LICENSE THIRD-PARTY.txt`.cwd(tempDirectory);

  const pack = async () => {
    await $`tar -czf ${archive} pomcp pomcp-worker LICENSE THIRD-PARTY.txt`.cwd(tempDirectory);

    const bytes = await Bun.file(join(tempDirectory, archive)).arrayBuffer();

    const hash = Bun.SHA256.hash(bytes, 'hex');

    await writeFile(join(tempDirectory, 'SHA256SUMS'), `${hash}  ${archive}\n`);
  };

  await pack();

  const stdin = await Bun.file(join(import.meta.dir, 'install.sh')).text();

  const install = (status = 0, version = '0.2.0') =>
    runBashScript({
      script: '-c',
      args: ['exec sh'],
      stdin,
      tempDirectory,
      stubDirectory,
      commands: [
        'sh',
        'cmp',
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
      env: { STATUS: String(status), VERSION: version },
    });

  return {
    install,
    pack,
    url,
    stubDirectory,
    tempDirectory,
    local,
    directory,
    archive: join(tempDirectory, archive),
    sums: join(tempDirectory, 'SHA256SUMS'),
  };
}

test('it installs both executables and notices after checking PoB', async () => {
  const ctx = await setupTest();
  const result = await ctx.install();

  expect(result).toStrictEqual({
    exitCode: 0,
    stdout: `Downloading pomcp-v0.2.0-linux-x64.tar.gz
doctor --human
Installed @zgeoff/pomcp@0.2.0 to ${ctx.directory}/pomcp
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

test('it warns fresh users when the stable release cannot use installed PoB', async () => {
  const ctx = await setupTest();
  const result = await ctx.install(1, '0.1.0');

  expect(result).toStrictEqual({
    exitCode: 0,
    stdout: expect.stringContaining('doctor --human\nversion --human'),
    stderr: expect.stringMatching(
      /calculations will not work.*doctor --setup yourself.*Rerun this installer/su,
    ),
  });
});

test('it accepts a working 0.1.0 installation after an offline check', async () => {
  const ctx = await setupTest();
  const result = await ctx.install(0, '0.1.0');

  expect(result).toStrictEqual({
    exitCode: 0,
    stdout: expect.stringContaining('doctor --human\nInstalled'),
    stderr: '',
  });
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

test.each(['.bak', ' '])('it rejects a checksum for an archive with suffix %j', async (suffix) => {
  const ctx = await setupTest();
  const sums = await Bun.file(ctx.sums).text();

  await writeFile(ctx.sums, `${sums.trimEnd()}${suffix}\n`);

  const result = await ctx.install();

  expect(result).toStrictEqual({
    exitCode: 1,
    stdout: expect.stringContaining('Downloading'),
    stderr: expect.stringContaining('expected one entry'),
  });

  const remaining = await readdir(ctx.local);

  expect(remaining).toStrictEqual([]);
});

test('it rejects a malformed duplicate checksum before the shell reads the digest', async () => {
  const ctx = await setupTest();
  const sums = await Bun.file(ctx.sums).text();

  await writeFile(ctx.sums, `${sums}${'\0'.repeat(64)}${sums.slice(64)}`);

  const result = await ctx.install();

  expect(result).toStrictEqual({
    exitCode: 1,
    stdout: expect.stringContaining('Downloading'),
    stderr: expect.stringContaining('expected one entry'),
  });
});

test.each(['0a2b0', 'pomcp-v0.2.0-'])(
  '#curl changes only the archive version when the digest starts with %s',
  async (prefix) => {
    const ctx = await setupTest();

    const hash = prefix.padEnd(64, 'f');

    await writeFile(ctx.sums, `${hash}  pomcp-v0.2.0-linux-x64.tar.gz\n`);

    const result = await runBashScript({
      ...ctx,
      script: '-c',
      args: ['curl -fsSL "$URL" -o downloaded && cat downloaded'],
      commands: ['sed', 'cat'],
      env: { VERSION: '0.1.0', URL: `${ctx.url}0.1.0/SHA256SUMS` },
    });

    expect(result).toStrictEqual({
      exitCode: 0,
      stdout: `${hash}  pomcp-v0.1.0-linux-x64.tar.gz\n`,
      stderr: '',
    });
  },
);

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

test('it keeps the existing install when doctor fails during an update', async () => {
  const ctx = await setupTest();

  await ctx.install();

  const file = join(ctx.directory, 'pomcp');

  const previous = await Bun.file(file).text();
  const result = await ctx.install(1);

  expect(result).toStrictEqual({
    exitCode: 1,
    stdout: expect.stringContaining('doctor --human'),
    stderr: expect.stringContaining('doctor failed'),
  });

  const content = await Bun.file(file).text();

  expect(content).toBe(previous);

  const remaining = await readdir(ctx.local);

  expect(remaining).toStrictEqual(['pomcp']);
});

test('it keeps a user document saved over a notice', async () => {
  const ctx = await setupTest();

  await ctx.install();

  const file = join(ctx.directory, 'LICENSE');

  await writeFile(file, 'notes');

  const result = await ctx.install();

  expect(result).toStrictEqual({
    exitCode: 1,
    stdout: expect.any(String),
    stderr: expect.stringContaining('files changed'),
  });

  const content = await Bun.file(file).text();

  expect(content).toBe('notes');
});

test('it restores an interrupted install before retrying a failed download', async () => {
  const ctx = await setupTest();

  await ctx.install();

  await rename(ctx.directory, `${ctx.directory}.previous`);
  await writeFile(ctx.archive, 'truncated');

  const result = await ctx.install();

  expect(result).toStrictEqual({
    exitCode: 1,
    stdout: expect.any(String),
    stderr: expect.stringContaining('does not match'),
  });

  const remaining = await readdir(ctx.local);

  expect(remaining).toStrictEqual(['pomcp']);
});

test('it completes an update after an interruption left both copies', async () => {
  const ctx = await setupTest();

  await ctx.install();

  await cp(ctx.directory, `${ctx.directory}.previous`, { recursive: true });

  const result = await ctx.install();

  expect(result).toStrictEqual({
    exitCode: 0,
    stdout: expect.stringContaining('Installed'),
    stderr: '',
  });

  const remaining = await readdir(ctx.local);

  expect(remaining).toStrictEqual(['pomcp']);
});

test('it refuses an archive with a link in place of the executable', async () => {
  const ctx = await setupTest();

  await rename(join(ctx.tempDirectory, 'pomcp'), join(ctx.tempDirectory, 'other'));
  await symlink('/bin/true', join(ctx.tempDirectory, 'pomcp'));

  await ctx.pack();

  const result = await ctx.install();

  expect(result).toStrictEqual({
    exitCode: 1,
    stdout: expect.stringContaining('Downloading'),
    stderr: expect.stringContaining('regular files'),
  });
});

test('it restores the previous install when the final rename fails', async () => {
  const ctx = await setupTest();

  await ctx.install();

  const file = join(ctx.directory, 'pomcp');

  const previous = await Bun.file(file).text();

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
    stdout: expect.stringContaining('doctor --human'),
    stderr: expect.stringContaining('cannot install'),
  });

  const content = await Bun.file(file).text();

  expect(content).toBe(previous);

  const remaining = await readdir(ctx.local);

  expect(remaining).toStrictEqual(['pomcp']);
});
