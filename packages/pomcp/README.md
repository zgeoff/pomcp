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

**pomcp** (Path of MCP) lets your agent test changes to a saved Path of Building PoE2 character on
your PC.

## Install

Install both local tarballs with npm on Windows or Linux x64. Keep optional dependencies enabled.
Use Node.js 22 or later. Run setup once with internet access to download and verify the PoB source.

```sh
npm install -g ./zgeoff-pomcp-linux-x64-0.1.0.tgz ./zgeoff-pomcp-0.1.0.tgz
pomcp doctor --setup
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
- **[Explore PoB](../../docs/reference/session.md)**. Inspect live Lua objects and read the engine's
  source and tests between experiments.

## Configuration

Use `--dir` to select a local Builds folder. Read [session limits](../../docs/reference/session.md)
before giving an agent access to your builds.

## Documentation

See the [guides and reference](../../docs/README.md).
