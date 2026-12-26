import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { $ } from 'bun';
import { version } from '../../packages/pomcp/package.json';
import { checkPortable } from './check-portable.ts';
import { checkSession } from './check-session.ts';
import { releases } from './constants.ts';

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

  const notices = await readFile(join(folder, 'THIRD-PARTY.txt'), 'utf8');

  assert.match(notices, /Copyright \(c\) 2016 David Gowor/u);

  const environment = {
    ...process.env,
    HOME: folder,
    USERPROFILE: folder,
    APPDATA: folder,
    PATH: folder,
  };

  const missing = await $`${join(folder, binary)} doctor --setup --dir ${folder}`
    .env({ ...environment, POMCP_POB_DIR: join(folder, 'absent') })
    .quiet()
    .nothrow();

  assert.notEqual(missing.exitCode, 0);
  assert.match(missing.stderr.toString(), /POMCP_POB_DIR/u);

  const automatic: NodeJS.ProcessEnv = { ...environment };

  delete automatic['POMCP_POB_DIR'];

  for (const release of releases) {
    const parent = join(folder, release.game);

    await mkdir(parent);

    const installation = await checkPortable(parent, release);

    if (windows) {
      const documents = release.game === 'PoE1' ? 'Path of Building' : 'Path of Building (PoE2)';
      const settings = join(parent, 'Documents', documents);
      const marker = join(installation, 'installed.cfg');
      const saves = join(parent, 'Skills & Gear');

      await mkdir(settings, { recursive: true });
      await writeFile(marker, '');

      await writeFile(
        join(settings, 'Settings.xml'),
        `<${release.root}><Misc buildPath="${Bun.escapeHTML(saves)}"/></${release.root}>`,
      );

      const detected = await $`${join(folder, binary)} doctor --human`
        .env({ ...automatic, APPDATA: parent, USERPROFILE: parent, HOME: parent })
        .text();

      assert.ok(detected.includes(`${installation} (Windows default)`));
      assert.ok(detected.includes(`Builds in ${saves} (`));

      await unlink(marker);
    }

    await rename(installation, join(folder, release.folder));
  }

  if (windows) {
    const both = await $`${join(folder, binary)} doctor --human`.env(automatic).quiet().nothrow();

    assert.notEqual(both.exitCode, 0);
    assert.match(both.stderr.toString(), /both.*POMCP_POB_DIR/u);
  }

  for (const release of releases) {
    const installation = join(folder, release.folder);
    const selected = { ...environment, POMCP_POB_DIR: installation };
    const other = releases.find((candidate) => candidate.game !== release.game);

    assert.ok(other);

    for (const [index, command] of commands.entries()) {
      const directory = join(folder, `builds-${release.game}-${index}`);

      await mkdir(directory);

      const run = (...words: string[]) =>
        $`${command} ${words} --dir ${directory} --human`.env(selected).cwd(folder).quiet().text();

      const doctor = await run('doctor');

      assert.ok(doctor.includes(`${installation} (POMCP_POB_DIR)`));
      assert.ok(doctor.includes(`${release.game} · PoB ${release.version}`));

      const xml = await run('run', '--code', 'pob.new(); return pob.export()');

      assert.ok(xml.includes(`<${release.root}>`));

      const original = join(directory, 'Sample.xml');

      await writeFile(original, xml);

      if (index === 0 && release.game === 'PoE2') {
        const workerName = windows ? 'pomcp-worker.exe' : 'pomcp-worker';
        const worker = join(folder, workerName);
        const check = resolve('adapters/worker-luajit/src/test-utils/check-frames.ts');

        await $`bun ${check} ${worker} ${installation} ${original}`;
      }

      const script = join(directory, 'test.lua');

      await writeFile(script, 'return pob.recalculate().Life');

      const life = await run('run', '--build', 'Sample', script);

      assert.equal(life.trim(), release.life);

      await writeFile(join(directory, 'Other.xml'), `<${other.root}><Build/></${other.root}>`);

      await checkSession(command, directory, selected, {
        xml,
        release,
        other: join(folder, other.folder),
      });

      const after = await readFile(original, 'utf8');

      assert.equal(after, xml);
      process.stdout.write(`Verified ${release.game} ${command.join(' ')}\n`);
    }
  }
} finally {
  await rm(folder, { recursive: true, force: true });
}
