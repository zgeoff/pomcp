import { expect, test } from 'bun:test';
import { encodeHostFrame } from './encode-host-frame.ts';
import frames from './frames.json';
import { message } from './message.ts';

test('it accepts the worker wire examples', () => {
  const result: unknown = message.array().parse(frames.worker);

  expect(result).toStrictEqual(frames.worker);
});

test('it refuses a different wire version', () => {
  expect(message.safeParse({ version: 2, kind: 'open', name: 'Sample' }).success).toBeFalse();
});

test('it sends the host examples expected by Lua', () => {
  const outgoing = [
    encodeHostFrame({ code: 'return 42', build: 'Sample' }),
    encodeHostFrame({ code: 'return life' }),
    encodeHostFrame({ value: false }),
    encodeHostFrame({ value: ['Sample'] }),
    encodeHostFrame({ error: 'stop' }),
  ];

  expect(outgoing).toStrictEqual(frames.host.map((frame) => JSON.stringify(frame)));
});

test('it exchanges tree and jewel requests with byte counts or zero for a missing file', () => {
  const binary = frames.binary;

  const actual: unknown = {
    tree: message.parse(binary.tree),
    jewel: message.parse(binary.jewel),
    size: encodeHostFrame({ value: 4 }),
    missing: encodeHostFrame({ value: 0 }),
  };

  expect(actual).toStrictEqual({
    tree: binary.tree,
    jewel: binary.jewel,
    size: JSON.stringify(binary.size),
    missing: JSON.stringify(binary.missing),
  });
});
