# Build and test

Use an x64 host with the Bun version in `.bun-version`, npm and tar. On Linux, install Make and a C
compiler. On Windows, run the commands in an x64 Visual Studio developer shell.

1. Run `bun install --frozen-lockfile` to install repository tools.
2. Run `bun run build`. The build verifies pinned LuaJIT and luautf8 sources, compiles the
   executables and packs the native archive and npm tarballs under `dist/artifacts`.
3. On Linux, install `unzip`. Save the official portable ZIPs in `dist/`.

   - Save
     [PoE 1 v2.69.1](https://github.com/PathOfBuildingCommunity/PathOfBuilding/releases/download/v2.69.1/PathOfBuildingCommunity-Portable.zip)
     as `dist/poe1.zip`.
   - Save
     [PoB2 0.28.0](https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/releases/download/v0.28.0/PathOfBuildingCommunity-PoE2-Portable.zip)
     as `dist/portable.zip`.

4. Run `bun run ci:artifacts` to test the archive and npm installation with temporary builds. Expect
   one verification line per game for each installation.

CI tests one launcher on both platforms and keeps each archive and npm tarball with its SHA-256
checksum. To enable publishing, follow the [release runbook](../runbooks/releasing.md).
