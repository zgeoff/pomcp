import { expect, test } from 'bun:test';
import { isInstallationPath } from './is-installation-path.ts';

test.each([
  ['/PoB2', false],
  [String.raw`\PoB2`, false],
  [String.raw`\\host\share`, false],
  ['C:PoB2', false],
  ['K:/PoB2', false],
  ['ſ:/PoB2', false],
  ['D:/PoB2', true],
  [String.raw`C:\Tools\PoB2`, true],
] as const)('it checks whether %s identifies a local Windows drive', (path, expected) => {
  expect(isInstallationPath(path, 'win32')).toBe(expected);
});

test.each([
  ['/home/me/PoB2', true],
  ['relative', false],
  ['//host/share', false],
] as const)('it checks whether %s is a local Linux path', (path, expected) => {
  expect(isInstallationPath(path, 'linux')).toBe(expected);
});
