import { expect, test } from 'bun:test';
import frames from './frames.json';
import { message } from './message.ts';

test('it accepts the worker wire examples', () => {
  const result: unknown = message.array().parse(frames);

  expect(result).toStrictEqual(frames);
});

test('it refuses a different wire version', () => {
  expect(message.safeParse({ version: 2, kind: 'open', name: 'Sample' }).success).toBeFalse();
});
