import { expect, test } from 'bun:test';
import { isSafeName } from './is-safe-name.ts';

test.each([
  '..',
  '.',
  'A/Other',
  String.raw`A\Other`,
  'CON',
  'aux.txt',
  'a:stream',
  'LPT1',
  'trail.',
  'nul ',
  'bad\u0000name',
  ' name',
  'x'.repeat(121),
])('it rejects the unsafe component %j', (name) => {
  expect(isSafeName(name)).toBeFalse();
});

test.each(['My Ranger', 'ranger.2', '魔女'])('it accepts the build name %s', (name) => {
  expect(isSafeName(name)).toBeTrue();
});
