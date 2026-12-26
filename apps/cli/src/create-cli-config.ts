import { contract } from '@pomcp/contract';
import type { CLIConfig } from '@zgeoff/orpc-cli';

export function createCLIConfig(serve: (directory?: string) => Promise<string | null>) {
  return {
    name: 'pomcp',
    contract,
    overrides: {
      'pomcp.execute': { hidden: true },
      'pomcp.reset': { hidden: true },
      'pomcp.run': {
        command: ['run'],
        positionals: ['file'],
        human: (result) => result.output,
      },
      'pomcp.builds': {
        command: ['builds'],
        human: (result) => result.builds.join('\n') || 'No saved builds.',
      },
      'pomcp.version': {
        command: ['version'],
        human: (result) => `pomcp ${result.version}`,
      },
      'pomcp.doctor': {
        command: ['doctor'],
        human: (result) =>
          `${result.game} · PoB ${result.pob} from ${result.source} (${result.reason})\nBuilds in ${result.directory} (${result.builds ?? 'unavailable'})`,
      },
    },
    extra: {
      mcp: {
        description: 'Serve two MCP tools over stdio.',
        args: {
          dir: { type: 'string', description: 'Local Builds folder for the selected game.' },
        },
        async run(context) {
          const value = context.values['dir'];
          const directory = typeof value === 'string' ? value : undefined;

          const failure = await serve(directory);

          if (failure !== null) {
            return { kind: 'refused', code: 'REFUSED', message: failure };
          }

          return { kind: 'ok', output: null };
        },
      },
    },
  } satisfies CLIConfig<typeof contract>;
}
