import { expect, test } from 'bun:test';
import { pickReleaseMode } from './pick-release-mode.ts';

test.each([
  ['updates the release PR when the bootstrap tag exists', ['0.1.0', '0.0.0', true], 'update'],
  ['waits for the manual bootstrap tag', ['0.1.0', '0.0.0', false], 'wait'],
  ['ships a release merge', ['0.1.1', '0.1.0', false], 'ship'],
  ['retries the original merge after tagging', ['0.1.1', '0.1.0', true], 'ship'],
  ['waits when the previous release merge has no tag', ['0.1.1', '0.1.1', false], 'wait'],
  ['ignores manifest edits that keep the same root version', ['0.1.1', '0.1.1', true], 'update'],
] as const)('it %s', (_, [version, previous, tagged], expected) => {
  expect(pickReleaseMode(version, previous, tagged)).toBe(expected);
});
