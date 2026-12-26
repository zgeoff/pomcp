# Session limits and Lua helpers

Give a trusted client access only to builds you want it to see. Lua can read saved character data
and notes and can create new XML variants. Your MCP client may send results to its model provider.
Review changes in stock PoB before using them.

## Setup and discovery

On Windows, pomcp looks in `%APPDATA%\Path of Building Community (PoE2)`. For a portable copy, a
custom installation, Wine or Linux, set `POMCP_POB_DIR` to the absolute local path of the folder
containing `manifest.xml` and `Launch.lua`. Set `POMCP_POB_DIR` in your MCP client's environment
too.

```powershell
$env:POMCP_POB_DIR = 'D:\Tools\PoB2'
```

```sh
export POMCP_POB_DIR="$HOME/PoB2"
```

Run `pomcp doctor --human` to see the installation path, how pomcp selected it and the PoB version.
An invalid `POMCP_POB_DIR` stops the check. Correct the path or remove the override to use the
Windows default.

Choose a PoB installation you trust because the worker runs its Lua code and reads its data. The
manifest check detects incomplete updates. Verify the origin of the files separately. pomcp ships
MIT-licensed headless support without game data or images.

Each `pomcp run` loads the PoB files again. An MCP worker keeps the files it loaded until it stops.
After a PoB update, call `pomcp_reset` and reopen your build. If the files fail the manifest check,
finish the update or repair PoB and retry. Find the PoB version in `pob` in CLI and MCP results.

By default pomcp looks for `Documents/Path of Building (PoE2)/Settings.xml` under your home folder,
then under OneDrive. It reads `Misc.buildPath` or uses the adjacent `Builds` folder. For portable
installs, Wine or a redirected Documents folder, pass `--dir` followed by the local Builds path to
`builds`, `run`, `mcp` or `doctor`. The doctor reports a null build count for an unavailable folder.

## Experiments

`pomcp_execute` accepts a single Lua source string in `code`. Print or return a small result.
Globals and functions persist in one server. A CLI run starts fresh. Commands emit JSON by default.
Add `--human` for plain text.

| Call                                  | Result                                                                         |
| ------------------------------------- | ------------------------------------------------------------------------------ |
| `help()`, `pob.version()`             | Lua helper reference and PoB version                                           |
| `pob.builds()`, `pob.open(name)`      | List saved names, then open one as `build`                                     |
| `pob.new()`, `pob.load(text)`         | Start fresh or load XML or a compressed share code without a file association  |
| `pob.changed()`, `pob.reload()`       | Check the saved original for changes or discard edits and reread it            |
| `pob.recalculate()`, `pob.export()`   | Recompute the main output or return PoE2 XML                                   |
| `pob.propose(name, notes)`            | Append notes to a variant under `Builds/pomcp/<original>/` and return its path |
| `inspect(value)`, `source(fn)`        | Show fields or a function's definition with preceding annotations              |
| `examples(symbol)`, `search(pattern)` | Find up to 24 matches for a Lua pattern. Installed PoB omits test examples.    |
| `read(path, start, stop)`             | Read up to 80 numbered lines from the source the worker loaded                 |

Use a distinct file name for each proposal. Originals with the same base name share a proposal
folder. Before saving a proposal, Bun checks the current XML against the copy you opened. Bun
refuses to overwrite an existing file. The proposal stays on disk if a later Lua expression fails. A
proposal needs a volume with hard links, such as NTFS or ext4. pomcp checks the source before and
after linking a complete file. Stock PoB and pomcp share no lock. Finish saving before proposing and
repeat the experiment if you save during a proposal. Save edits in PoB before trying them in pomcp.

Discovery scans up to 4,096 entries and 24 subfolder levels. Point `--dir` at a smaller folder if
you reach either limit.

## Isolation and recovery

The server starts one LuaJIT worker on demand. Bun passes only source data and JSON over pipes. The
worker accepts only Lua source text from the agent. The agent's code has no access to OS, native
module, debug, network or filesystem APIs. PoB reads its source files from the worker's memory. The
worker runs with FFI disabled and a 640 MiB process limit. Language-level isolation cannot contain a
native interpreter defect or a local process racing filesystem checks. Use trusted local folders
without symlinks or junctions.

The worker accepts one call at a time. Each call has 15 seconds and up to 127 file requests. A slow
local file operation can delay the timeout response. XML and output each have a 2 MiB limit. Return
selected fields from cyclic or large objects. A timeout or worker exit clears memory. After a Lua
error, earlier mutations can persist. Call `pomcp_reset` with `{}` to discard the session, then
reopen the build.

Headless calculations omit rendering and online functions. pomcp has no account, trade, pricing or
PoE1 support.
