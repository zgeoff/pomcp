<div align="center">
  <h1>@zgeoff/pomcp</h1>

  <p>
    <a href="https://www.npmjs.com/package/@zgeoff/pomcp"><img src="https://img.shields.io/npm/v/@zgeoff/pomcp" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>

  <p>
    <a href="../../docs/README.md">Documentation</a> •
    <a href="../../docs/guides/compare.md">Compare a ring</a>
  </p>
</div>

**pomcp** (Path of MCP) lets your agent test changes to a saved Path of Building character in PoE 1
or PoE 2.

## Install

Install Path of Building Community for your game on Windows or Linux x64. If you installed PoB for
both games, [set `POMCP_POB_DIR`](../../docs/reference/session.md#setup-and-discovery) to the
installation folder you want to use. Use the same setting for portable copies, custom paths, Wine or
Linux.

Use Node.js 22 or later and keep optional dependencies enabled.

```sh
npm install -g @zgeoff/pomcp
pomcp doctor
```

## Usage

Save a character in PoB, find its name and check its Life.

```sh
pomcp builds
pomcp run --build Ranger --code "return pob.recalculate().Life"
```

Set your MCP client's command to `pomcp` and its arguments to `["mcp"]`.

## Features

- **[Compare a ring](../../docs/guides/compare.md)**. Preview an item and save a named variant with
  notes. Open it in PoB through **Compare > Import > Import from Folder**.
- **[Explore PoB](../../docs/reference/session.md)**. Inspect live Lua objects and search the
  installed Lua source.

## Configuration

Use `--dir` to select a local Builds folder. Read [session limits](../../docs/reference/session.md)
before giving an agent access to your builds.

## Documentation

See the [guides and reference](../../docs/README.md).
