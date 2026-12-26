import assert from 'node:assert/strict';
import { appendFile, copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { name, version } from '../../packages/pomcp/package.json';

const output = process.env['GITHUB_OUTPUT'];

assert.ok(output !== undefined && output !== '');
assert.match(version, /^\d+\.\d+\.\d+$/u);

const assets = 'dist/assets';
const packages = 'dist/npm';
const launcher = `zgeoff-pomcp-${version}.tgz`;
const native = [];
const sums = [];

await mkdir(assets);
await mkdir(packages);

const wrapper = {
  folder: 'packages/pomcp',
  name,
  version,
  file: launcher,
  ...(await readDigests(join('dist/linux-x64', launcher))),
};

for (const platform of ['linux-x64', 'win32-x64']) {
  const directory = join('dist', platform);
  const extension = platform === 'linux-x64' ? 'tar.gz' : 'zip';
  const archive = `pomcp-v${version}-${platform}.${extension}`;
  const file = `zgeoff-pomcp-${platform}-${version}.tgz`;

  const digests = await readDigests(join(directory, file));

  const checksum = `${await readSHA256(join(directory, archive))}  ${archive}`;

  const manifest = await Bun.file(join(directory, 'SHA256SUMS')).text();
  const wrapperDigest = await readSHA256(join(directory, launcher));

  assert.equal(wrapperDigest, wrapper.sha256);

  assert.deepStrictEqual(
    manifest.trimEnd().split('\n').toSorted(),
    [checksum, `${digests.sha256}  ${file}`, `${wrapper.sha256}  ${launcher}`].toSorted(),
  );

  await copyFile(join(directory, archive), join(assets, archive));
  await copyFile(join(directory, file), join(packages, file));

  sums.push(checksum);

  // The launcher manifest owns the release version of both generated packages.
  native.push({ folder: wrapper.folder, name: `${name}-${platform}`, version, file, ...digests });
}

await copyFile(join('dist/linux-x64', launcher), join(packages, launcher));

const checksums = `${sums.join('\n')}\n`;

await writeFile(join(assets, 'SHA256SUMS'), checksums);

await appendFile(
  output,
  [
    `version=${version}`,
    `sha256sums=${Bun.SHA256.hash(checksums, 'hex')}`,
    `native=${JSON.stringify(native)}`,
    `wrapper=${JSON.stringify([wrapper])}`,
    '',
  ].join('\n'),
);

async function readSHA256(path: string) {
  const bytes = await Bun.file(path).bytes();

  return Bun.SHA256.hash(bytes, 'hex');
}

async function readDigests(path: string) {
  const bytes = await Bun.file(path).bytes();

  return {
    sha256: Bun.SHA256.hash(bytes, 'hex'),
    integrity: `sha512-${Bun.SHA512.hash(bytes, 'base64')}`,
  };
}
