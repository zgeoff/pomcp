import { contract } from '@pomcp/contract';
import type { CLIConfig } from '@zgeoff/orpc-cli';

export function createCLIConfig(serve: (directory?: string) => Promise<void>) {
  return {
    name: 'pomcp',
    contract,
    overrides: {
      'pomcp.execute': { hidden: true },
      'pomcp.reset': { hidden: true },
      'pomcp.run': {
        command: ['run'],
        positionals: ['file'],
        flags: { code: { fromFile: true } },
        human: (result) => result.output,
      },
      'pomcp.builds': {
        command: ['builds'],
        human: (result) => result.builds.join('\n') || 'No saved builds.',
      },
      'pomcp.version': {
        command: ['version'],
        human: (result) => `pomcp ${result.version} (PoB ${result.revision})`,
      },
      'pomcp.doctor': {
        command: ['doctor'],
        human: (result) =>
          `PoB ${result.pob}\n${result.directory} (${result.builds ?? 'unavailable'})\n${
            result.cache
          }`,
      },
    },
    extra: {
      mcp: {
        description: 'Serve two MCP tools over stdio.',
        args: { dir: { type: 'string', description: 'Local PoE2 Builds folder.' } },
        async run(context) {
          const value = context.values['dir'];
          const directory = typeof value === 'string' ? value : undefined;

          await serve(directory);

          return { kind: 'ok', output: null };
        },
      },
    },
  } satisfies CLIConfig<typeof contract>;
}
