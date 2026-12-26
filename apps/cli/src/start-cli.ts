import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { McpRegistrar } from '@orpc/mcp';
import { createRouterClient, implement } from '@orpc/server';
import { createBuilds, resolveBuildDirectory } from '@pomcp/builds-local';
import { contract } from '@pomcp/contract';
import { createSession } from '@pomcp/session';
import type { Result } from '@pomcp/session';
import { createWorker, installEngine, revision } from '@pomcp/worker-luajit';
import { runContractCLI } from '@zgeoff/orpc-cli';
import type { CLIIO } from '@zgeoff/orpc-cli';
import { createCLIConfig } from './create-cli-config.ts';

interface Options {
  home: string;
  cache: string;
  executable: string;
  version: string;
  io: CLIIO;
  spawn: typeof Bun.spawn;
  download: typeof fetch;
}

export async function startCLI(options: Options, argv: string[]) {
  const worker = createWorker({ ...options, timeoutMs: 15_000 });
  const api = implement(contract).pomcp;
  const directory = (override?: string) => resolveBuildDirectory(options.home, override);
  const session = (folder: string) => createSession(createBuilds(folder), worker);
  let local: ReturnType<typeof session> | undefined;

  const tools = {
    execute: api.execute.handler(async (ctx) => {
      if (!local) {
        throw new Error('No MCP session.');
      }

      const result = await local.run(ctx.input.code);

      return resolveOutput(result, ctx.errors.REFUSED);
    }),
    reset: api.reset.handler(() => {
      local?.reset();

      return { reset: true as const };
    }),
  };

  const serve = async (override?: string) => {
    local = session(directory(override));

    const server = new McpServer({ name: 'pomcp', version: options.version });

    await new McpRegistrar(tools).register(server);

    const closed = Promise.withResolvers<void>();

    // The MCP SDK exposes a callback property instead of EventTarget.
    // oxlint-disable-next-line unicorn/prefer-add-event-listener
    server.server.onclose = () => {
      local?.reset();
      closed.resolve();
    };

    await server.connect(new StdioServerTransport());

    await closed.promise;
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

        const result = await session(directory(input.dir)).run(code, input.build);

        return resolveOutput(result, refuse);
      }),
      builds: api.builds.handler((ctx) => {
        const builds = createBuilds(directory(ctx.input.dir)).list();
        const refuse = ctx.errors.REFUSED;

        if (!Array.isArray(builds)) {
          throw refuse({ message: builds.message });
        }

        return { builds };
      }),
      doctor: api.doctor.handler(async (ctx) => {
        const input = ctx.input;
        const refuse = ctx.errors.REFUSED;

        if (input.setup === true) {
          try {
            await installEngine(options.cache, options.download, input.archive);
          } catch {
            throw refuse({
              message: `Setup failed. Check the pinned ZIP, network and cache path: ${options.cache}`,
            });
          }
        }

        const folder = directory(input.dir);
        const builds = createBuilds(folder).list();

        const response = await session(folder).run('return pob.version()');

        const result = resolveOutput(response, refuse);

        return {
          pob: result.output,
          directory: folder,
          builds: Array.isArray(builds) ? builds.length : null,
          cache: options.cache,
        };
      }),
      version: api.version.handler(() => ({ version: options.version, revision })),
    },
  };

  try {
    return await runContractCLI({
      ...createCLIConfig(serve),
      io: {
        ...options.io,
        writeStdout: (text) => {
          if (!local) {
            options.io.writeStdout(text);
          }
        },
      },
      argv,
      version: options.version,
      client: createRouterClient(router),
    });
  } finally {
    worker.stop();
  }
}

interface Failure {
  message: string;
}

function resolveOutput(result: Result, refuse: (input: Failure) => Error) {
  if (result.kind === 'result') {
    return { output: result.output };
  }

  throw refuse({ message: result.message });
}
