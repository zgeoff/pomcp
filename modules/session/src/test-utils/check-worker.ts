import assert from 'node:assert/strict';
import type { Answer, Request, Worker } from '../types.ts';

export async function checkWorker(worker: Worker, respond: (message: Request) => Promise<Answer>) {
  const run = (code: string) => worker.run(code, undefined, respond);

  try {
    const result = await run(
      'pob.builds(); pob.open("Sample"); pob.changed(); pob.propose("Ring",""); pob.reload(); pob.load("XML"); pob.new(); life=42;return life',
    );

    assert.deepEqual(result, { kind: 'result', game: 'PoE2', pob: '0.28.0', output: '42' });

    const failure = await run('error("stop",0)');

    assert.deepEqual(failure, { kind: 'refused', message: 'stop' });

    const retained = await run('return life');

    assert.deepEqual(retained, result);
    worker.stop();

    const pending = run('while true do end');

    worker.stop();

    const cancelled = await pending;

    assert.equal(cancelled.kind, 'lost');

    const clean = await run('return life');

    assert.deepEqual(clean, { kind: 'result', game: 'PoE2', pob: '0.28.0', output: 'nil' });
  } finally {
    worker.stop();
  }
}
