import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { McpRegistrar } from '@orpc/mcp';
import { createRouterClient, implement } from '@orpc/server';
import { createBuilds, resolveBuildDirectory } from '@pomcp/builds-local';
import { contract } from '@pomcp/contract';
import { createSession } from '@pomcp/session';
import type { Refusal, Result, Worker } from '@pomcp/session';
import { createWorker } from '@pomcp/worker-luajit';
import type { Installation } from '@pomcp/worker-luajit';
import { runContractCLI } from '@zgeoff/orpc-cli';
import type { CLIIO } from '@zgeoff/orpc-cli';
import type { Clock } from '@zgeoff/std';
import { createCLIConfig } from './create-cli-config.ts';
import { escapeControls } from './escape-controls.ts';

interface Options {
  clock: Clock;
  home: string;
  installation: Installation | Refusal;
  executable: string;
  version: string;
  io: CLIIO;
  spawn: typeof Bun.spawn;
}

export async function startCLI(options: Options, argv: string[]) {
  const api = implement(contract).pomcp;
  let worker: Worker | undefined;
  let local: ReturnType<typeof createSession> | undefined;

  const open = (override?: string) => {
    const installation = options.installation;

    if (installation.kind === 'refused') {
      return installation;
    }

    const folder = resolveBuildDirectory(options.home, installation, override);

    if (typeof folder !== 'string') {
      return folder;
    }

    const builds = createBuilds(folder, installation.game);

    const startSession = () => {
      worker = createWorker({ ...options, installation, timeoutMs: 15_000 });

      return createSession(builds, worker);
    };

    return { kind: 'ready' as const, installation, folder, builds, startSession };
  };

  const tools = {
    execute: api.execute.handler(async (ctx) => {
      if (!local) {
        throw new Error('No MCP session.');
      }

      const result = await local.run(ctx.input.code);

      return resolveOutput(result, ctx.errors.REFUSED);
    }),
    reset: api.reset.handler(async () => {
      await local?.reset();

      return { reset: true as const };
    }),
  };

  const serve = async (override?: string) => {
    const selected = open(override);

    if (selected.kind === 'refused') {
      return selected.message;
    }

    local = selected.startSession();

    const server = new McpServer({ name: 'pomcp', version: options.version });

    await new McpRegistrar(tools).register(server);

    const closed = Promise.withResolvers<void>();

    // The MCP SDK exposes a callback property instead of EventTarget.
    // oxlint-disable-next-line unicorn/prefer-add-event-listener
    server.server.onclose = () => {
      worker?.stop();
      closed.resolve();
    };

    await server.connect(new StdioServerTransport());

    await closed.promise;

    return null;
  };

  const router = {
    pomcp: {
      ...tools,
      run: api.run.handler(async (ctx) => {
        const input = ctx.input;
        const refuse = ctx.errors.REFUSED;

        if ((input.file === undefined) === (input.code === undefined)) {
          throw refuse({ message: 'Supply one Lua file or --code.' });
        }

        let code = input.code;

        if (input.file !== undefined) {
          try {
            code = await options.io.readTextFile(input.file);
          } catch {
            throw refuse({ message: 'Cannot read the Lua file.' });
          }
        }

        if (code === undefined || code === '' || code.length > 2_097_152) {
          throw refuse({ message: 'Give up to 2 MiB of Lua.' });
        }

        const selected = open(input.dir);

        if (selected.kind === 'refused') {
          throw refuse({ message: selected.message });
        }

        const result = await selected.startSession().run(code, input.build);

        return resolveOutput(result, refuse);
      }),
      builds: api.builds.handler(async (ctx) => {
        const refuse = ctx.errors.REFUSED;
        const selected = open(ctx.input.dir);

        if (selected.kind === 'refused') {
          throw refuse({ message: selected.message });
        }

        const builds = await selected.builds.list();

        if (!Array.isArray(builds)) {
          throw refuse({ message: builds.message });
        }

        return { builds, game: selected.installation.game };
      }),
      doctor: api.doctor.handler(async (ctx) => {
        const input = ctx.input;
        const refuse = ctx.errors.REFUSED;
        const selected = open(input.dir);

        if (selected.kind === 'refused') {
          throw refuse({ message: selected.message });
        }

        const builds = await selected.builds.list();
        const response = await selected.startSession().run('return pob.version()');

        const result = resolveOutput(response, refuse);

        if (result.output !== result.pob) {
          throw refuse({ message: 'PoB version mismatch. Finish the update and retry.' });
        }

        return {
          pob: result.pob,
          game: result.game,
          directory: selected.folder,
          builds: Array.isArray(builds) ? builds.length : null,
          source: selected.installation.path,
          reason: selected.installation.reason,
        };
      }),
      version: api.version.handler(() => ({ version: options.version })),
    },
  };

  try {
    return await runContractCLI({
      ...createCLIConfig(serve),
      io: {
        ...options.io,
        writeStderr: (text) => {
          options.io.writeStderr(escapeControls(text));
        },
        writeStdout: (text) => {
          if (!local) {
            options.io.writeStdout(escapeControls(text));
          }
        },
      },
      argv,
      version: options.version,
      client: createRouterClient(router),
    });
  } finally {
    worker?.stop();
  }
}

interface Failure {
  message: string;
}

function resolveOutput(result: Result, refuse: (input: Failure) => Error) {
  if (result.kind === 'result') {
    return { output: result.output, pob: result.pob, game: result.game };
  }

  throw refuse({ message: result.message });
}
