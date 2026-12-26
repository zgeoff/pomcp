# Build and test

Use an x64 host with the Bun version in `.bun-version`, npm and tar. Linux needs Make and a C
compiler. On Windows, run the commands in an x64 Visual Studio developer shell.

1. Run `bun install --frozen-lockfile` to install repository tools.
2. Run `bun run build`. The build verifies pinned LuaJIT and luautf8 sources, compiles the
   executables and packs the native archive and npm tarballs under `dist/artifacts`.
3. Run `bun run ci:artifacts` to test the archive and npm install with temporary builds. Set
   `POMCP_ARCHIVE` to the absolute path of the pinned ZIP to reuse a local download. Expect one
   verification line per installation.

CI runs the same commands on both platforms and keeps the tested bytes with SHA-256 checksums. The
workflows have no release or publish step.
