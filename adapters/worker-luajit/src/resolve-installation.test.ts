import { expect, test } from 'bun:test';
import { join } from 'node:path';
import { resolveInstallation } from './resolve-installation.ts';

test.each(['', '/portable', '/missing'])(
  'it honors an explicit installation %j even when invalid',
  (path) => {
    expect(resolveInstallation(path, '/roaming')).toStrictEqual({ path, reason: 'POMCP_POB_DIR' });
  },
);

test('it selects the Windows installer location under roaming application data', () => {
  expect(resolveInstallation(undefined, '/roaming')).toStrictEqual({
    path: join('/roaming', 'Path of Building Community (PoE2)'),
    reason: 'Windows default',
  });
});
