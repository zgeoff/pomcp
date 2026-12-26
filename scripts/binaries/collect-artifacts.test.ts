import { expect, test } from 'bun:test';
import { join, resolve } from 'node:path';
import { createTempDir, writeTreeFiles } from '@zgeoff/testing/fs';
import { $ } from 'bun';
import { version } from '../../packages/pomcp/package.json';

async function setupTest() {
  const path = createTempDir('collect-artifacts').path;
  const script = resolve('scripts/binaries/collect-artifacts.ts');
  const output = join(path, 'output');
  const launcher = `zgeoff-pomcp-${version}.tgz`;
  const linux = `pomcp-v${version}-linux-x64.tar.gz`;
  const windows = `pomcp-v${version}-win32-x64.zip`;
  const linuxPackage = `zgeoff-pomcp-linux-x64-${version}.tgz`;
  const windowsPackage = `zgeoff-pomcp-win32-x64-${version}.tgz`;

  for (const [platform, archive, file] of [
    ['linux-x64', linux, linuxPackage],
    ['win32-x64', windows, windowsPackage],
  ] as const) {
    const sums = [file, launcher, archive].map(
      (entry) => `${Bun.SHA256.hash(entry, 'hex')}  ${entry}`,
    );

    await writeTreeFiles(join(path, 'dist', platform), {
      [file]: file,
      [launcher]: launcher,
      [archive]: archive,
      SHA256SUMS: `${sums.join('\n')}\n`,
    });
  }

  return {
    path,
    output,
    launcher,
    linux,
    windows,
    linuxPackage,
    windowsPackage,
    run: () =>
      $`bun ${script}`
        .cwd(path)
        .env({ ...process.env, GITHUB_OUTPUT: output })
        .quiet(),
  };
}

test('it stages both archives and records the exact native and launcher tarballs separately', async () => {
  const ctx = await setupTest();

  await ctx.run();

  const sums = `${Bun.SHA256.hash(ctx.linux, 'hex')}  ${ctx.linux}\n${Bun.SHA256.hash(ctx.windows, 'hex')}  ${ctx.windows}\n`;
  const folder = 'packages/pomcp';

  const native = [
    {
      folder,
      name: '@zgeoff/pomcp-linux-x64',
      version,
      file: ctx.linuxPackage,
      sha256: Bun.SHA256.hash(ctx.linuxPackage, 'hex'),
      integrity: `sha512-${Bun.SHA512.hash(ctx.linuxPackage, 'base64')}`,
    },
    {
      folder,
      name: '@zgeoff/pomcp-win32-x64',
      version,
      file: ctx.windowsPackage,
      sha256: Bun.SHA256.hash(ctx.windowsPackage, 'hex'),
      integrity: `sha512-${Bun.SHA512.hash(ctx.windowsPackage, 'base64')}`,
    },
  ];

  const wrapper = [
    {
      folder,
      name: '@zgeoff/pomcp',
      version,
      file: ctx.launcher,
      sha256: Bun.SHA256.hash(ctx.launcher, 'hex'),
      integrity: `sha512-${Bun.SHA512.hash(ctx.launcher, 'base64')}`,
    },
  ];

  const assets = join(ctx.path, 'dist/assets');
  const packages = join(ctx.path, 'dist/npm');

  expect({
    output: await Bun.file(ctx.output).text(),
    checksums: await Bun.file(join(assets, 'SHA256SUMS')).text(),
    linux: await Bun.file(join(assets, ctx.linux)).text(),
    windows: await Bun.file(join(assets, ctx.windows)).text(),
    nativeLinux: await Bun.file(join(packages, ctx.linuxPackage)).text(),
    nativeWindows: await Bun.file(join(packages, ctx.windowsPackage)).text(),
    wrapper: await Bun.file(join(packages, ctx.launcher)).text(),
  }).toStrictEqual({
    output: `version=${version}\nsha256sums=${Bun.SHA256.hash(sums, 'hex')}\nnative=${JSON.stringify(native)}\nwrapper=${JSON.stringify(wrapper)}\n`,
    checksums: sums,
    linux: ctx.linux,
    windows: ctx.windows,
    nativeLinux: ctx.linuxPackage,
    nativeWindows: ctx.windowsPackage,
    wrapper: ctx.launcher,
  });
});

test.each([
  ['changed archive', `pomcp-v${version}-win32-x64.zip`, 'changed'],
  ['missing package', `zgeoff-pomcp-win32-x64-${version}.tgz`, null],
  ['different launcher', `zgeoff-pomcp-${version}.tgz`, 'different'],
  ['malformed checksum list', 'SHA256SUMS', 'bad'],
] as const)('it refuses a %s from the Windows build', async (_, file, content) => {
  const ctx = await setupTest();

  await writeTreeFiles(join(ctx.path, 'dist/win32-x64'), { [file]: content });

  const result = await ctx.run().nothrow();

  expect(result.exitCode).not.toBe(0);
});
