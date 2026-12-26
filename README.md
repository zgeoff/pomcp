<div align="center">
  <h1>pomcp</h1>

  <p>
    <a href="https://www.npmjs.com/package/@zgeoff/pomcp"><img src="https://img.shields.io/npm/v/@zgeoff/pomcp" alt="npm version"></a>
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"></a>
  </p>

  <p>
    <a href="./docs/README.md">Documentation</a> •
    <a href="./docs/guides/compare.md">Compare a ring</a>
  </p>
</div>

**pomcp** lets your agent try gear and passive changes on a saved Path of Building (PoE2) character.

> How can I fit a Headhunter into my build without giving up too much?

Open **Compare > Import > Import from Folder** in PoB to try your agent’s proposal alongside your
build.

## Install

Both installers verify the archive and run `pomcp doctor --setup`. The first run downloads about
[481 MiB of PoB source](./docs/reference/session.md#setup-and-discovery).

```powershell
# Windows x64 (PowerShell 5.1 or later)
Invoke-RestMethod -UseBasicParsing https://raw.githubusercontent.com/zgeoff/pomcp/main/install.ps1 | Invoke-Expression
```

```sh
# Linux x64
(installer=$(curl -fsSL https://raw.githubusercontent.com/zgeoff/pomcp/main/install.sh) && printf %s "$installer" | sh)
```

Run the PATH command the installer prints for your current shell. Rerun the installer to update.

To install manually, run `npm install -g @zgeoff/pomcp` (Node.js 22+). Or extract the
[release archive](https://github.com/zgeoff/pomcp/releases/latest) and add its folder to PATH. In
either case, run `pomcp doctor --setup` next.

## Usage

Save your build in PoB. Check the version and folder. Replace `Ranger` with your build name.

```sh
pomcp doctor --human
pomcp builds --human
pomcp run --build "Ranger" --code "return pob.recalculate().Life" --human
```

Expect your maximum Life. [Can't find your build?](./docs/reference/session.md#setup-and-discovery)

## Configure a trusted MCP client

Your client can send builds and notes to its model provider. Use this entry for `mcpServers`.

```json
{ "mcpServers": { "pomcp": { "command": "pomcp", "args": ["mcp"] } } }
```

If the client can't find `pomcp`, set `command` to the printed file path. Use `/` in Windows paths.

## Features

> On my Ranger, how much damage do I lose when the boss isn't shocked?

Compare the same skill with shock on and off. Plan around the lower DPS for long fights.

> I've got three passive points. Which nearby nodes give me the most Life without a respec?

Ask for the path including travel nodes. Save the result as `Three Points` and compare it in PoB.

## Documentation

See the [guides](./docs/README.md) and [Lua helpers](./docs/reference/session.md).
