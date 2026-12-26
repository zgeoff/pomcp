import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { $ } from 'bun';
import { version } from '../../packages/pomcp/package.json';
import { checkSession } from './check-session.ts';

const folder = await mkdtemp(join(tmpdir(), 'pomcp-'));

const artifacts = resolve('dist/artifacts');
const windows = process.platform === 'win32';
const platform = `${process.platform}-${process.arch}`;
const suffix = windows ? 'zip' : 'tar.gz';
const binary = windows ? 'pomcp.exe' : 'pomcp';
const archive = join(artifacts, `pomcp-v${version}-${platform}.${suffix}`);
const launcher = join(artifacts, `zgeoff-pomcp-${version}.tgz`);
const native = join(artifacts, `zgeoff-pomcp-${platform}-${version}.tgz`);

try {
  await writeFile(join(folder, 'package.json'), '{"private":true}');

  await $`npm install --offline --ignore-scripts --no-audit --no-fund ${native} ${launcher}`.cwd(
    folder,
  );

  await $`tar -xf ${archive} -C ${folder}`;

  const npm = join(folder, 'node_modules', '@zgeoff', 'pomcp', 'bin', 'pomcp.js');
  const node = Bun.which('node');

  assert.ok(node !== null);

  const commands = [[join(folder, binary)], [node, npm]];
  const cache = join(folder, 'cache');
  const local = process.env['POMCP_ARCHIVE'];
  const args = local === undefined ? [] : ['--archive', local];
  const environment = { ...process.env, PATH: folder, POMCP_CACHE: cache };

  for (const [index, command] of commands.entries()) {
    const directory = join(folder, `builds-${index}`);

    await mkdir(directory);

    const run = (...words: string[]) =>
      $`${command} ${words} --dir ${directory} --human`.env(environment).cwd(folder).quiet().text();

    const doctor = await run('doctor', '--setup', ...args);

    assert.match(doctor, /PoB 0\.28\.0/u);

    const xml = await run('run', '--code', 'pob.new(); return pob.export()');

    assert.match(xml, /<PathOfBuilding2>/u);

    const original = join(directory, 'Sample.xml');

    await writeFile(original, xml);

    if (index === 0) {
      const workerName = windows ? 'pomcp-worker.exe' : 'pomcp-worker';
      const worker = join(folder, workerName);
      const check = resolve('adapters/worker-luajit/src/test-utils/check-frames.ts');

      await $`bun ${check} ${worker} ${cache} ${original}`;
    }

    const script = join(directory, 'test.lua');

    await writeFile(script, 'return pob.recalculate().Life');

    const life = await run('run', '--build', 'Sample', script);

    assert.equal(life.trim(), '42');

    await checkSession(command, directory, environment, xml);

    const after = await readFile(original, 'utf8');

    assert.equal(after, xml);
    process.stdout.write(`Verified ${command.join(' ')}\n`);
  }
} finally {
  await rm(folder, { recursive: true, force: true });
}
