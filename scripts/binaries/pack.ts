import { copyFile, mkdir, readdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { $ } from 'bun';
import { version } from '../../apps/cli/package.json';
import manifest from '../../packages/pomcp/package.json';
import { appendNotices } from './append-notices.ts';
import { compileWorker } from './compile-worker.ts';

const windows = process.platform === 'win32';
const platform = `${process.platform}-${process.arch}`;

if (process.arch !== 'x64' || (!windows && process.platform !== 'linux')) {
  throw new Error('Use Windows or Linux x64.');
}

const name = `pomcp-${platform}`;
const folder = resolve('dist', name);
const artifacts = resolve('dist', 'artifacts');

await mkdir(folder, { recursive: true });
await mkdir(artifacts, { recursive: true });
await compileWorker(folder, windows);

const executable = windows ? 'pomcp.exe' : 'pomcp';

const result = await Bun.build({
  metafile: true,
  entrypoints: ['apps/cli/src/main.ts'],
  compile: {
    outfile: join(folder, executable),
    autoloadBunfig: false,
    autoloadDotenv: false,
    autoloadTsconfig: false,
    autoloadPackageJson: false,
  },
  define: { 'process.env.POMCP_COMPILED': '"1"' },
  minify: true,
});

if (!result.metafile) {
  throw new Error('Missing build manifest.');
}

await appendNotices(folder, Object.keys(result.metafile.inputs));
await copyFile('LICENSE', join(folder, 'LICENSE'));

const files = [
  executable,
  windows ? 'pomcp-worker.exe' : 'pomcp-worker',
  'LICENSE',
  'THIRD-PARTY.txt',
];

const platformPackage = {
  name: `@zgeoff/${name}`,
  version: manifest.version,
  description: manifest.description,
  license: manifest.license,
  repository: manifest.repository,
  os: [process.platform],
  cpu: [process.arch],
  files,
};

if (
  version !== manifest.version ||
  manifest.optionalDependencies[windows ? '@zgeoff/pomcp-win32-x64' : '@zgeoff/pomcp-linux-x64'] !==
    manifest.version
) {
  throw new Error('Update the optional package version.');
}

await writeFile(join(folder, 'package.json'), JSON.stringify(platformPackage, null, 2));

const packages = Bun.argv.includes('--native-only') ? [folder] : ['packages/pomcp', folder];

for (const path of packages) {
  await $`npm pack --ignore-scripts --pack-destination ${artifacts}`.cwd(path);
}

const base = join(artifacts, `pomcp-v${manifest.version}-${platform}`);

if (windows) {
  const archive = `${base}.zip`;

  await $`tar -a -cf ${archive} -C ${folder} ${platformPackage.files}`;
} else {
  await $`tar -czf ${base}.tar.gz -C ${folder} ${platformPackage.files}`;
}

const sums: string[] = [];

for (const file of await readdir(artifacts)) {
  if (file === 'SHA256SUMS') {
    continue;
  }

  const hash = new Bun.CryptoHasher('sha256');

  for await (const chunk of Bun.file(join(artifacts, file)).stream()) {
    hash.update(chunk);
  }

  sums.push(`${hash.digest('hex')}  ${file}`);
}

await writeFile(join(artifacts, 'SHA256SUMS'), `${sums.join('\n')}\n`);
