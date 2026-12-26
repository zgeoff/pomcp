import type { Answer, Request, Result, Worker } from '@pomcp/session';
import type { Clock } from '@zgeoff/std';
import engine from '../lua/engine.lua' with { type: 'text' };
import reflection from '../lua/reflection.lua' with { type: 'text' };
import session from '../lua/session.lua' with { type: 'text' };
import { encodeHostFrame } from './encode-host-frame.ts';
import { readJewel } from './installation/read-jewel.ts';
import { message } from './message.ts';
import { protocol } from './protocol.ts';
import { readEngine } from './read-engine.ts';
import type { Installation } from './types.ts';

interface Options {
  executable: string;
  installation: Installation;
  spawn: typeof Bun.spawn;
  clock: Clock;
  timeoutMs: number;
}

const script = [
  engine,
  reflection,
  `local schema = [==[${JSON.stringify(protocol)}]==]`,
  session,
].join('\n');

export function createWorker(options: Options): Worker {
  let current: ReturnType<typeof start> | undefined;

  const stop = () => {
    current?.controller.abort();
    current?.child.kill('SIGKILL');
    current = undefined;
  };

  return {
    stop,
    async run(code, build, respond) {
      let timedOut = false;
      let active = current;
      const deadline = options.clock.now() + options.timeoutMs;

      const cancel = options.clock.schedule(() => {
        timedOut = true;

        stop();
      }, options.timeoutMs);

      try {
        if (!active) {
          const snapshot = readEngine(options.installation);

          if (snapshot.kind === 'refused') {
            return snapshot;
          }

          const started = start(options, snapshot.version, snapshot.jewels, snapshot.trees);

          current = started;
          active = started;

          await started.child.stdin.write(`${String(Buffer.byteLength(script))}\n${script}`);

          for (const chunk of snapshot.sources) {
            await started.child.stdin.write(chunk);
            await started.child.stdin.flush();
          }
        }

        const signal = active.controller.signal;

        const checkTime = () => {
          signal.throwIfAborted();

          if (options.clock.now() >= deadline) {
            timedOut = true;
            throw new Error('Deadline reached.');
          }
        };

        const result = await run(active, code, build, async (request, cancellation) => {
          checkTime();

          const reply = await respond(request, cancellation);

          checkTime();

          return reply;
        });

        checkTime();

        return result;
      } catch (error) {
        if (!current && !timedOut && active) {
          return { kind: 'lost', message: 'Session reset.' };
        }

        stop();

        const reason =
          error instanceof Error && 'code' in error && error.code === 'EPERM'
            ? 'Permission denied. Allow local worker processes and stdin/stdout pipes.'
            : 'Worker stopped. Check that pomcp-worker is executable beside pomcp, finish any PoB update and reopen the build.';

        return {
          kind: 'lost',
          message: timedOut ? 'Time limit exceeded. Session reset.' : reason,
        };
      } finally {
        cancel();
      }
    },
  };
}

function start(
  options: Options,
  version: string,
  jewels: ReadonlyMap<string, string | null>,
  trees: ReadonlyMap<string, () => Buffer>,
) {
  const child = options.spawn([options.executable, String(process.pid)], {
    env: {},
    stdin: 'pipe',
    stdout: 'pipe',
    stderr: 'ignore',
  });

  return {
    child,
    version,
    jewels,
    trees,
    folder: options.installation.path,
    game: options.installation.game,
    controller: new AbortController(),
    reader: child.stdout.getReader(),
  };
}

async function run(
  worker: ReturnType<typeof start>,
  code: string,
  build: string | undefined,
  respond: (request: Request, signal: AbortSignal) => Promise<Answer>,
): Promise<Result> {
  await worker.child.stdin.write(`${encodeHostFrame({ code, build })}\n`);

  for (let count = 0; count < 128; count++) {
    await worker.child.stdin.flush();

    const line = await readLine(worker.reader);

    const frame = message.parse(JSON.parse(line));

    if (frame.kind === 'result') {
      return { kind: 'result', game: worker.game, output: frame.output, pob: worker.version };
    }

    if (frame.kind === 'error') {
      return { kind: 'refused', message: frame.error };
    }

    const signal = worker.controller.signal;

    signal.throwIfAborted();

    if (frame.kind === 'jewel' || frame.kind === 'tree') {
      const table =
        frame.kind === 'tree'
          ? worker.trees.get(frame.name)?.()
          : readJewel(worker.folder, worker.jewels, frame.name);

      await worker.child.stdin.write(`${encodeHostFrame({ value: table?.length ?? 0 })}\n`);

      if (table) {
        const chunkBytes = 1024 * 1024;

        for (let offset = 0; offset < table.length; offset += chunkBytes) {
          await worker.child.stdin.write(table.subarray(offset, offset + chunkBytes));
          await worker.child.stdin.flush();
        }
      }

      continue;
    }

    const response = await respond(frame, signal);

    signal.throwIfAborted();

    await worker.child.stdin.write(`${encodeHostFrame(response)}\n`);
  }

  throw new Error('Too many file requests.');
}

async function readLine(reader: ReturnType<typeof start>['reader']) {
  const chunks: Uint8Array[] = [];
  let size = 0;

  while (size < 13 * 1024 * 1024) {
    const part = await reader.read();

    if (part.done) {
      throw new Error('Worker closed.');
    }

    const value = part.value;

    size += value.length;

    chunks.push(value);

    if (value.includes(10)) {
      return Buffer.concat(chunks).toString('utf8');
    }
  }

  throw new Error('Frame too large.');
}
