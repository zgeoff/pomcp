# Session limits and Lua helpers

Give a trusted client access only to builds you want it to see. Lua can read saved character data
and notes and can create new XML variants. Your MCP client may send results to its model provider.
Review changes in stock PoB before using them.

## Setup and discovery

On Windows, pomcp uses the only default PoB installation it finds. If both folders exist, choose one
with `POMCP_POB_DIR`, even if one copy needs repair.

| Game  | Windows installation                          | Folder under Documents    |
| ----- | --------------------------------------------- | ------------------------- |
| PoE 1 | `%APPDATA%\Path of Building Community`        | `Path of Building`        |
| PoE 2 | `%APPDATA%\Path of Building Community (PoE2)` | `Path of Building (PoE2)` |

For portable copies, custom paths, Wine or Linux, set `POMCP_POB_DIR` to the absolute path of the
local folder containing `manifest.xml` and `Launch.lua`. To select PoE 1 in PowerShell, run

```powershell
$env:POMCP_POB_DIR = "$env:APPDATA\Path of Building Community"
```

For a portable PoE 2 copy on Linux, use its extracted folder.

```sh
export POMCP_POB_DIR="$HOME/PoB2"
```

Run `pomcp doctor --human` to check the game, PoB version, installation and Builds folder. Choose a
trusted installation because pomcp runs its Lua code. pomcp identifies the game from the manifest
and checks the source files before starting the worker. If the check fails, repair the selected
installation. pomcp never downloads missing files or tries a different installation.

Set `POMCP_POB_DIR` in your MCP client too. Restart the server to change games. After you update the
selected PoB installation, call `pomcp_reset` and reopen your build. Until reset or exit, the worker
keeps the copy it loaded. Each `pomcp run` starts fresh. JSON results for `pomcp run` and
`pomcp_execute` include the game in `game` and the installed version in `pob`.

With `installed.cfg`, pomcp looks for the game's `Settings.xml` under Documents, then OneDrive
Documents. A portable copy keeps settings in the installation folder. pomcp uses `Misc.buildPath` or
the adjacent `Builds` folder. To select another local Builds folder, pass `--dir` to `builds`,
`run`, `mcp` or `doctor`. `--dir` changes only where pomcp looks for saves and writes proposals.
`pomcp doctor` reports a null build count for an unavailable folder.

Only saves for the selected game appear in the list. XML and share codes must match that game. pomcp
never converts saves.

## Experiments

`pomcp_execute` accepts a single Lua source string in `code`. Print or return a small result.
Globals and functions persist in one server. A CLI run starts fresh. Commands emit JSON by default.
Add `--human` for plain text.

| Call                                | Result                                                                        |
| ----------------------------------- | ----------------------------------------------------------------------------- |
| `help()`, `pob.version()`           | Quick reference and PoB version                                               |
| `pob.builds()`, `pob.open(name)`    | List saved names, then open one as `build`                                    |
| `pob.new()`, `pob.load(text)`       | Start fresh or load XML or a compressed share code without a file association |
| `pob.changed()`, `pob.reload()`     | Check the saved original for changes or discard edits and reread it           |
| `pob.recalculate()`, `pob.export()` | Recompute the main output or return the game’s XML                            |
| `pob.propose(name, notes)`          | Save notes and XML in `Builds/pomcp/<game>/<original>/` and return its path   |
| `inspect(value)`, `source(fn)`      | Show fields or a function's definition with preceding annotations             |
| `search(pattern)`                   | Find up to 24 matches for a Lua pattern in the loaded source                  |
| `examples(symbol)`                  | Explain that installed PoB omits upstream tests and suggest `search`          |
| `read(path, start, stop)`           | Read up to 80 numbered lines from the source the worker loaded                |

Use a distinct file name for each proposal. Within each game, originals with the same base name
share a proposal folder. Before saving a proposal, Bun checks the current XML against the copy you
opened. Bun refuses to overwrite an existing file. The proposal stays on disk if a later Lua
expression fails. A proposal needs a volume with hard links, such as NTFS or ext4. pomcp checks the
source before and after linking a complete file. Stock PoB and pomcp share no lock. Finish saving
before proposing and repeat the experiment if you save during a proposal. Only the player can see
unsaved PoB edits.

Discovery scans up to 4,096 entries and 24 subfolder levels. Point `--dir` at a smaller folder if
you reach either limit.

## Isolation and recovery

The server starts one LuaJIT worker on demand. Bun passes verified PoB files and JSON over pipes.
The worker accepts only Lua source text from the agent. The agent's code has no access to OS, native
module, debug, network or filesystem APIs. PoB sees a virtual source tree. The worker has FFI
disabled and a 640 MiB process limit. Language-level isolation cannot contain a native interpreter
defect or a local process racing filesystem checks. Use trusted local folders without symlinks or
junctions.

The worker accepts one call at a time. Each call has 15 seconds and up to 127 file requests. A slow
local file operation can delay the timeout response. XML and output each have a 2 MiB limit. Return
selected fields from cyclic or large objects. A timeout or worker exit clears memory. After a Lua
error, earlier mutations can persist. Call `pomcp_reset` with `{}` to discard the session, then
reopen the build.

Headless calculations omit rendering, accounts, trade and pricing.

## PoE 1 Timeless Jewels

To calculate how a Timeless Jewel or Historic Abyss jewel affects passives, open a build that uses
one. When PoB needs a lookup table, pomcp checks the local `.zip` file or its numbered `.zip.partN`
files against the manifest from session startup. It ignores cached `.bin` files and never writes to
the installation.

If pomcp cannot verify or load a required table, it refuses results and proposals for that session.
Finish the PoB update or repair the installation. Call `pomcp_reset` and reopen the build.
