import type { Answer, Request, Result, Worker } from '@pomcp/session';
import engine from '../lua/engine.lua' with { type: 'text' };
import reflection from '../lua/reflection.lua' with { type: 'text' };
import session from '../lua/session.lua' with { type: 'text' };
import { message } from './message.ts';
import { readEngine } from './read-engine.ts';

interface Options {
  executable: string;
  cache: string;
  spawn: typeof Bun.spawn;
  timeoutMs: number;
}

const script = [engine, reflection, session].join('\n');

export function createWorker(options: Options): Worker {
  let current: ReturnType<typeof start> | undefined;

  const stop = () => {
    current?.child.kill('SIGKILL');
    current = undefined;
  };

  return {
    stop,
    async run(code, build, respond) {
      let timedOut = false;

      const timer = setTimeout(() => {
        timedOut = true;

        stop();
      }, options.timeoutMs);

      try {
        if (!current) {
          const sources = readEngine(options.cache);

          if (!sources) {
            return {
              kind: 'refused',
              message: 'Missing or altered PoB cache. Run pomcp doctor --setup.',
            };
          }

          current = start(options);

          await current.child.stdin.write(`${String(Buffer.byteLength(script))}\n${script}`);
          await current.child.stdin.write(sources);
        }

        return await run(current, code, build, respond);
      } catch (error) {
        stop();

        const reason =
          error instanceof Error && 'code' in error && error.code === 'EPERM'
            ? 'Permission denied. Allow local worker processes and stdin/stdout pipes.'
            : 'Worker stopped. Check that pomcp-worker is executable beside pomcp, then reopen the build.';

        return {
          kind: 'lost',
          message: timedOut ? 'Time limit exceeded. Session reset.' : reason,
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

function start(options: Options) {
  const child = options.spawn([options.executable], {
    env: {},
    stdin: 'pipe',
    stdout: 'pipe',
    stderr: 'ignore',
  });

  return { child, reader: child.stdout.getReader() };
}

async function run(
  worker: ReturnType<typeof start>,
  code: string,
  build: string | undefined,
  respond: (request: Request) => Answer,
): Promise<Result> {
  await worker.child.stdin.write(`${JSON.stringify({ version: 1, code, build })}\n`);

  for (let count = 0; count < 128; count++) {
    await worker.child.stdin.flush();

    const line = await readLine(worker.reader);

    const frame = message.parse(JSON.parse(line));

    if (frame.kind === 'result') {
      return { kind: 'result', output: frame.output };
    }

    if (frame.kind === 'error') {
      return { kind: 'refused', message: frame.error };
    }

    await worker.child.stdin.write(`${JSON.stringify({ version: 1, ...respond(frame) })}\n`);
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
