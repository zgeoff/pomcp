#!/usr/bin/env bun
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { revision } from '@pomcp/worker-luajit';
import { systemClock } from '@zgeoff/std';
import { z } from 'zod';
import { version } from '../package.json';
import { startCLI } from './start-cli.ts';

const env = z
  .strictObject({ cache: z.string().min(1).optional() })
  .parse({ cache: process.env['POMCP_CACHE'] });

const home = homedir();

const folder =
  process.env['POMCP_COMPILED'] === '1'
    ? dirname(process.execPath)
    : resolve(import.meta.dir, '../../../dist');

const binary = process.platform === 'win32' ? 'pomcp-worker.exe' : 'pomcp-worker';
const executable = join(folder, binary);
const cache = join(env.cache ?? join(home, '.cache', 'pomcp'), revision);
const args = process.argv.slice(2);

process.exitCode = await startCLI(
  {
    home,
    cache,
    executable,
    version,
    clock: systemClock,
    spawn: Bun.spawn,
    download: fetch,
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
