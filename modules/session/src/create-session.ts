import { match } from 'ts-pattern';
import type { Answer, Build, Builds, Refusal, Request, Result, Worker } from './types.ts';

const detached = { error: 'Open a saved build with pob.open(name) first.' };

export function createSession(builds: Builds, worker: Worker) {
  let source: Build | undefined;
  let busy = false;

  const open = (name: string): Answer => {
    const saved = builds.open(name);

    if (saved.kind === 'refused') {
      return { error: saved.message };
    }

    source = saved;

    return { value: saved.xml };
  };

  const respond = (message: Request): Answer =>
    match(message)
      .with({ kind: 'builds' }, () => answer(builds.list()))
      .with({ kind: 'open' }, (request) => open(request.name))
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
      .with({ kind: 'reload' }, () => (source ? open(source.name) : detached))
      .with({ kind: 'changed' }, () => {
        if (!source) {
          return detached;
        }

        const current = builds.open(source.name);

        return { value: current.kind === 'refused' || current.xml !== source.xml };
      })
      .with({ kind: 'propose' }, (request) =>
        source ? answer(builds.propose(source, request.name, request.text)) : detached,
      )
      .exhaustive();

  const reset = () => {
    worker.stop();

    source = undefined;
  };

  return {
    reset,
    async run(code: string, build?: string): Promise<Result> {
      if (busy) {
        return { kind: 'refused', message: 'Session busy. Wait for the previous call.' };
      }

      busy = true;

      try {
        const result = await worker.run(code, build, respond);

        if (result.kind === 'lost') {
          reset();
        }

        return result;
      } finally {
        busy = false;
      }
    },
  };
}

function answer(value: string | string[] | Refusal): Answer {
  return typeof value === 'string' || Array.isArray(value) ? { value } : { error: value.message };
}
