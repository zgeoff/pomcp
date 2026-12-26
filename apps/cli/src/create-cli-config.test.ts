import { expect, test } from 'bun:test';
import { buildCLISnapshot } from '@zgeoff/orpc-cli';
import { createCLIConfig } from './create-cli-config.ts';

test('it matches the checked-in command interface', async () => {
  const config = createCLIConfig(() => Promise.resolve(null));

  const expected = await Bun.file(new URL('../commands.json', import.meta.url)).text();

  const actual: unknown = JSON.parse(buildCLISnapshot(config));
  const snapshot: unknown = JSON.parse(expected);

  expect(actual).toStrictEqual(snapshot);
});
