#!/usr/bin/env bun
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { resolveInstallation } from '@pomcp/worker-luajit';
import { systemClock } from '@zgeoff/std';
import { z } from 'zod';
import { version } from '../package.json';
import { startCLI } from './start-cli.ts';

const env = z
  .strictObject({ installation: z.string().optional(), appData: z.string().optional() })
  .parse({
    installation: process.env['POMCP_POB_DIR'],
    appData: process.platform === 'win32' ? process.env['APPDATA'] : undefined,
  });

const home = homedir();

const folder =
  process.env['POMCP_COMPILED'] === '1'
    ? dirname(process.execPath)
    : resolve(import.meta.dir, '../../../dist');

const binary = process.platform === 'win32' ? 'pomcp-worker.exe' : 'pomcp-worker';
const executable = join(folder, binary);
const args = process.argv.slice(2);

process.exitCode = await startCLI(
  {
    home,
    installation: resolveInstallation(env.installation, env.appData),
    executable,
    version,
    clock: systemClock,
    spawn: Bun.spawn,
    io: {
      writeStdout: (text) => {
        process.stdout.write(text);
      },
      writeStderr: (text) => {
        process.stderr.write(text);
      },
      readTextFile: (path) => Bun.file(path).text(),
    },
  },
  args,
);
