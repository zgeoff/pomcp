import { oc } from '@orpc/contract';
import { mcp } from '@orpc/mcp';
import { z } from 'zod';

const code = z
  .string()
  .min(1)
  .max(2_097_152)
  .describe('Lua source. Use return or print for output, for example return help().');

const directory = z
  .string()
  .min(1)
  .describe('Local Builds folder for the selected game. Overrides Settings.xml only.')
  .optional();

const names = z.array(z.string());
const game = z.enum(['PoE1', 'PoE2']).describe('Game identified by the installed PoB manifest.');

const output = z.strictObject({
  game,
  output: z.string(),
  pob: z.string().describe('PoB version used for this result.'),
});

const procedure = oc.errors({ REFUSED: {} });

export const contract = {
  pomcp: {
    execute: procedure
      .meta(
        mcp.tool({
          name: 'pomcp_execute',
          description:
            'Run Lua in the selected PoE1 or PoE2 session and return the output, game and PoB version. Start with return help() or return pob.builds(), then pob.open("name"). Globals persist until reset. Only pob.propose creates a comparison XML. Return a small result or use inspect().',
        }),
      )
      .input(z.strictObject({ code }))
      .output(output),
    reset: procedure
      .meta(
        mcp.tool({
          name: 'pomcp_reset',
          description:
            'Discard the Lua session and its experiments. Use this after a PoB update to load the installed version on your next call. Saved files and proposals stay on disk.',
        }),
      )
      .input(z.strictObject({}))
      .output(z.strictObject({ reset: z.literal(true) })),
    run: procedure
      .meta(mcp.tool({ description: 'Run one Lua experiment with --code or a file.' }))
      .input(
        z.strictObject({
          dir: directory,
          build: z.string().describe('Saved name from builds.').optional(),
          code: code.optional(),
          file: z.string().describe('Lua file path.').optional(),
        }),
      )
      .output(output),
    builds: procedure
      .meta(mcp.tool({ description: 'List saved builds for the selected game.' }))
      .input(z.strictObject({ dir: directory }))
      .output(z.strictObject({ game, builds: names })),
    doctor: procedure
      .meta(
        mcp.tool({
          description:
            'Show the game, PoB version, installation and Builds folder. Set POMCP_POB_DIR to select PoB.',
        }),
      )
      .input(
        z.strictObject({
          dir: directory,
          setup: z.boolean().describe('Compatibility alias for the same offline check.').optional(),
        }),
      )
      .output(
        z.strictObject({
          game,
          pob: z.string(),
          directory: z.string(),
          builds: z.number().nullable(),
          source: z.string(),
          reason: z.string(),
        }),
      ),
    version: procedure
      .meta(mcp.tool({ description: 'Show the pomcp version. Use doctor for PoB.' }))
      .input(z.strictObject({}))
      .output(z.strictObject({ version: z.string() })),
  },
};
