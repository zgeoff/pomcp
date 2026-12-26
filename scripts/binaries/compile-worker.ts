import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { $ } from 'bun';
import { unzipSync } from 'fflate';

export async function compileWorker(destination: string, windows: boolean) {
  const jit = await download(
    'LuaJIT/LuaJIT',
    'b82d612fe6d4d9901e63cb9fb9d7ddd201b03180',
    '2b9dd947e6207003aaaa3b37417501fbeff006daac1d1316ebf28cdfe5ce56ef',
  );

  const utf = await download(
    'starwing/luautf8',
    '1bb70d45208d4033dcc75efee968be70534dd3ab',
    '753852004d9374104337170ad6cc4289fdfe2fdd27c30fe73b6746ee0d717b2a',
  );

  const source = join(jit, 'src');
  const bridge = resolve('adapters/worker-luajit/worker.c');
  const unicode = join(utf, 'lutf8lib.c');

  if (windows) {
    const batch = join(source, 'msvcbuild.bat');

    const text = await readFile(batch, 'utf8');

    await writeFile(
      batch,
      text.replaceAll('-D FFI ', '').replace('LJCOMPILE=cl ', 'LJCOMPILE=cl /DLUAJIT_DISABLE_FFI '),
    );

    await $`cmd.exe /c msvcbuild.bat static`.cwd(source);

    const output = join(destination, 'pomcp-worker.exe');

    await $`cl /nologo /O2 /MT /std:c11 /I. ${bridge} ${unicode} lua51.lib /Fe:${output}`.cwd(
      source,
    );
  } else {
    await $`make -s -j2 BUILDMODE=static XCFLAGS=-DLUAJIT_DISABLE_FFI`.cwd(jit);

    const output = join(destination, 'pomcp-worker');

    await $`cc -O2 -I. ${bridge} ${unicode} libluajit.a -lm -ldl -o ${output}`.cwd(source);
  }

  const copyright = await readFile(join(jit, 'COPYRIGHT'), 'utf8');
  const license = await readFile(join(utf, 'LICENSE'), 'utf8');

  await writeFile(join(destination, 'THIRD-PARTY.txt'), [copyright, license].join('\n'));
}

async function download(repo: string, revision: string, checksum: string) {
  const folder = resolve('dist', 'sources', revision);
  const archive = join(folder, 'source.zip');
  const file = Bun.file(archive);

  if (!(await file.exists())) {
    const response = await fetch(`https://codeload.github.com/${repo}/zip/${revision}`);

    if (!response.ok) {
      throw new Error(`Download failed for ${repo}`);
    }

    await Bun.write(archive, response);
  }

  // The pre-download BunFile caches the missing file's size.
  const bytes = await Bun.file(archive).bytes();

  if (Bun.SHA256.hash(bytes, 'hex') !== checksum) {
    throw new Error(`Checksum mismatch for ${repo}`);
  }

  for (const [path, data] of Object.entries(unzipSync(bytes))) {
    const name = path.slice(path.indexOf('/') + 1);

    if (path.endsWith('/')) {
      await mkdir(join(folder, name), { recursive: true });

      continue;
    }

    await Bun.write(join(folder, name), data);
  }

  return folder;
}
