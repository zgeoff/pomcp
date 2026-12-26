import { z } from 'zod';
import { protocol } from './protocol.ts';

const frame = z.strictObject({ version: z.literal(protocol.version) });
const name = z.string().max(protocol.nameBytes);
const text = z.string().max(protocol.textBytes);

export const message = z.discriminatedUnion('kind', [
  frame.extend({ kind: z.literal(protocol.result), output: text }),
  frame.extend({ kind: z.literal(protocol.error), error: z.string().max(protocol.errorBytes) }),
  frame.extend({ kind: z.literal(protocol.simple) }),
  frame.extend({ kind: z.literal(protocol.jewel), name }),
  frame.extend({ kind: z.literal(protocol.tree), name }),
  frame.extend({ kind: z.literal(protocol.open), name }),
  frame.extend({ kind: z.literal(protocol.load), text }),
  frame.extend({ kind: z.literal(protocol.propose), generation: z.int(), name, text }),
]);
