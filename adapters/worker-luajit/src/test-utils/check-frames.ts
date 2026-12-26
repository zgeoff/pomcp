import assert from 'node:assert/strict';
import { checkWorker } from '@pomcp/session/test-utils/check-worker';
import { systemClock } from '@zgeoff/std';
import { createWorker } from '../create-worker.ts';
import frames from '../frames.json';
import { checkBinaryFrames } from './check-binary-frames.ts';

const [executable, folder, original] = process.argv.slice(2);

assert.ok(executable !== undefined && folder !== undefined && original !== undefined);

const xml = await Bun.file(original).text();

const worker = createWorker({
  executable,
  installation: { kind: 'selected', game: 'PoE2', path: folder, reason: 'POMCP_POB_DIR' },
  clock: systemClock,
  spawn: Bun.spawn,
  timeoutMs: 15_000,
});

const received = new Set<string>();

await checkWorker(worker, (message) => {
  const golden = frames.worker.find((frame) => frame.kind === message.kind);

  received.add(message.kind);

  if (message.kind === 'propose') {
    assert.match(message.text, /<PathOfBuilding2>/u);
    assert.deepEqual({ ...message, text: 'XML' }, golden);
  } else {
    assert.deepEqual(message, golden);
  }

  if (message.kind === 'capture') {
    return Promise.resolve({ value: 1 });
  }

  if (message.kind === 'builds') {
    return Promise.resolve({ value: ['Sample'] });
  }

  if (message.kind === 'changed') {
    return Promise.resolve({ value: false });
  }

  return Promise.resolve({ value: xml });
});

for (const frame of frames.worker) {
  if (frame.kind !== 'result' && frame.kind !== 'error') {
    assert.ok(received.has(frame.kind));
  }
}

await checkBinaryFrames(executable, folder);
