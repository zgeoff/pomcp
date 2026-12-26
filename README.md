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

pomcp is an independent project. Grinding Gear Games has no affiliation with pomcp and does not
sponsor or endorse it.

> How can I fit a Headhunter into my build without giving up too much?

Open **Compare > Import > Import from Folder** in PoB to try your agent’s proposal alongside your
build.

## Install

Install
[Path of Building Community for PoE2](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/latest)
first. On Windows, pomcp looks in the default installation folder. If you use Linux, Wine or a
portable copy, [set `POMCP_POB_DIR`](./docs/reference/session.md#setup-and-discovery) before running
the installer.

The installer downloads and verifies the pomcp archive and runs `pomcp doctor`. Check the
[release assets](https://github.com/zgeoff/pomcp/releases/latest) for your platform’s download size.
pomcp calculates results offline using your local PoB files.

```powershell
# Windows x64 (PowerShell 5.1 or later)
Invoke-RestMethod -UseBasicParsing https://raw.githubusercontent.com/zgeoff/pomcp/main/install.ps1 | Invoke-Expression
```

```sh
# Linux x64
(installer=$(curl -fsSL https://raw.githubusercontent.com/zgeoff/pomcp/main/install.sh) && printf %s "$installer" | sh)
```

Run the PATH command the installer prints for your current shell. Rerun the installer to update.

For a manual install, run `npm install -g @zgeoff/pomcp` with Node.js 22 or later, or extract the
[release archive](https://github.com/zgeoff/pomcp/releases/latest) and add its folder to PATH. Run
`pomcp doctor` after either method.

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
