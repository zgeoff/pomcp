import { z } from 'zod';

const frame = z.object({ version: z.literal(1) });
const name = z.string().max(4096);
const text = z.string().max(2_097_152);

export const message = z.discriminatedUnion('kind', [
  frame.extend({ kind: z.literal('result'), output: text }),
  frame.extend({ kind: z.literal('error'), error: z.string().max(2048) }),
  frame.extend({ kind: z.literal(['builds', 'changed', 'reload', 'detach']) }),
  frame.extend({ kind: z.literal('open'), name }),
  frame.extend({ kind: z.literal('load'), text }),
  frame.extend({ kind: z.literal('propose'), name, text }),
]);
