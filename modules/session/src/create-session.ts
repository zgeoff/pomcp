import { match } from 'ts-pattern';
import type { Answer, Build, Builds, Refusal, Request, Result, Worker } from './types.ts';

const detached = { error: 'Open a saved build with pob.open(name) first.' };

export function createSession(builds: Builds, worker: Worker) {
  let source: Build | undefined;
  let pending: Promise<Result> | undefined;
  let generation = 0;

  const attach = (saved: Build | Refusal): Answer => {
    if (saved.kind === 'refused') {
      return { error: saved.message };
    }

    generation++;
    source = saved;

    return { value: saved.xml };
  };

  const respond = async (message: Request, signal: AbortSignal): Promise<Answer> => {
    const response = await match(message)
      .with({ kind: 'builds' }, async () => {
        const names = await builds.list(signal);

        return answer(names);
      })
      .with({ kind: 'open' }, async (request) => {
        const saved = await builds.open(request.name, signal);

        signal.throwIfAborted();

        return attach(saved);
      })
      .with({ kind: 'detach' }, () => {
        source = undefined;

        return { value: true };
      })
      .with({ kind: 'load' }, (request) => {
        const xml = builds.decode(request.text);

        if (typeof xml === 'string') {
          source = undefined;
        }

        return answer(xml);
      })
      .with({ kind: 'reload' }, () => (source ? attach(builds.read(source.name)) : detached))
      .with({ kind: 'changed' }, () => {
        if (!source) {
          return detached;
        }

        const current = builds.read(source.name);

        return { value: current.kind === 'refused' || current.xml !== source.xml };
      })
      .with({ kind: 'capture' }, () => (source ? { value: generation } : detached))
      .with({ kind: 'propose' }, (request) =>
        source && request.generation === generation
          ? answer(builds.propose(source, request.name, request.text))
          : { error: 'Source changed during export. Reopen the build.' },
      )
      .exhaustive();

    return response;
  };

  const reset = async () => {
    worker.stop();

    source = undefined;

    await pending;
  };

  return {
    reset,
    async run(code: string, build?: string): Promise<Result> {
      if (pending) {
        return { kind: 'refused', message: 'Session busy. Wait for the previous call.' };
      }

      try {
        pending = worker.run(code, build, respond);

        const result = await pending;

        if (result.kind === 'lost') {
          source = undefined;
        }

        return result;
      } finally {
        pending = undefined;
      }
    },
  };
}

function answer(value: string | string[] | Refusal): Answer {
  return typeof value === 'string' || Array.isArray(value) ? { value } : { error: value.message };
}
