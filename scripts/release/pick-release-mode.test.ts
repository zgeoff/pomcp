import { expect, test } from 'bun:test';
import { pickReleaseMode } from './pick-release-mode.ts';

test.each([
  ['updates the release PR when the bootstrap tag exists', ['0.1.0', true, true], 'update'],
  ['waits for the manual bootstrap tag', ['0.1.0', true, false], 'wait'],
  ['ships a release merge', ['0.1.1', true, false], 'ship'],
  ['retries the original merge after tagging', ['0.1.1', true, true], 'ship'],
  ['waits when the previous release merge has no tag', ['0.1.1', false, false], 'wait'],
  ['leaves earlier assets alone on a later push', ['0.1.1', false, true], 'update'],
] as const)('it %s', (_, [version, changed, tagged], expected) => {
  expect(pickReleaseMode(version, changed, tagged)).toBe(expected);
});
