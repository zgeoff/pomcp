import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { $ } from 'bun';
import { version } from '../../packages/pomcp/package.json';
import { checkPortable } from './check-portable.ts';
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

  const installation = await checkPortable(folder);
  const notices = await readFile(join(folder, 'THIRD-PARTY.txt'), 'utf8');

  assert.match(notices, /Copyright \(c\) 2016 David Gowor/u);

  const environment = {
    ...process.env,
    HOME: folder,
    USERPROFILE: folder,
    APPDATA: folder,
    PATH: folder,
    POMCP_POB_DIR: installation,
  };

  const missing = await $`${join(folder, binary)} doctor --setup --dir ${folder}`
    .env({ ...environment, POMCP_POB_DIR: join(folder, 'absent') })
    .quiet()
    .nothrow();

  assert.notEqual(missing.exitCode, 0);
  assert.match(missing.stderr.toString(), /POMCP_POB_DIR/u);

  if (windows) {
    const automatic: NodeJS.ProcessEnv = { ...environment };

    delete automatic['POMCP_POB_DIR'];

    const detected = await $`${join(folder, binary)} doctor --dir ${folder} --human`
      .env(automatic)
      .text();

    assert.ok(detected.includes(`${installation} (Windows default)`));
  }

  for (const [index, command] of commands.entries()) {
    const directory = join(folder, `builds-${index}`);

    await mkdir(directory);

    const run = (...words: string[]) =>
      $`${command} ${words} --dir ${directory} --human`.env(environment).cwd(folder).quiet().text();

    const doctor = await run('doctor');

    assert.ok(doctor.includes(`${installation} (POMCP_POB_DIR)`));
    assert.match(doctor, /PoB 0\.28\.0/u);

    const xml = await run('run', '--code', 'pob.new(); return pob.export()');

    assert.match(xml, /<PathOfBuilding2>/u);

    const original = join(directory, 'Sample.xml');

    await writeFile(original, xml);

    if (index === 0) {
      const workerName = windows ? 'pomcp-worker.exe' : 'pomcp-worker';
      const worker = join(folder, workerName);
      const check = resolve('adapters/worker-luajit/src/test-utils/check-frames.ts');

      await $`bun ${check} ${worker} ${installation} ${original}`;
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

  if (windows && process.env['GITHUB_EVENT_NAME'] === 'workflow_dispatch') {
    await $`powershell.exe -NoProfile -File ./install.test.ps1`.env({
      ...process.env,
      POMCP_POB_DIR: installation,
    });
  }
} finally {
  await rm(folder, { recursive: true, force: true });
}
