import { expect, test } from 'bun:test';
import { getMcpToolMeta } from '@orpc/mcp';
import { z } from 'zod';
import { contract } from './contract.ts';

test('it keeps both tool definitions and their JSON schemas in sync', async () => {
  const snapshot: unknown = await Bun.file(new URL('../tools.json', import.meta.url)).json();

  const tools: unknown = [contract.pomcp.execute, contract.pomcp.reset].map((procedure) => {
    const input = z.instanceof(z.ZodType).parse(procedure['~orpc'].inputSchemas?.[0]);
    const output = z.instanceof(z.ZodType).parse(procedure['~orpc'].outputSchemas?.[0]);

    return {
      meta: getMcpToolMeta(procedure),
      input: z.toJSONSchema(input, { io: 'input' }),
      output: z.toJSONSchema(output),
    };
  });

  expect(tools).toStrictEqual(snapshot);
});
