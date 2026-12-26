# Build and test

Use an x64 host with the Bun version in `.bun-version`, npm and tar. On Linux, install Make and a C
compiler. On Windows, run the commands in an x64 Visual Studio developer shell.

1. Run `bun install --frozen-lockfile` to install repository tools.
2. Run `bun run build`. The build verifies pinned LuaJIT and luautf8 sources, compiles the
   executables and packs the native archive and npm tarballs under `dist/artifacts`.
3. To reuse a local download, set `POMCP_ARCHIVE` to the absolute path of the pinned ZIP. Run
   `bun run ci:artifacts` to test the archive and npm installation with temporary builds. Expect one
   verification line per installation.

CI runs the same commands on both platforms and keeps the tested archive and npm tarballs with their
SHA-256 checksums. CI doesn't release or publish them.
