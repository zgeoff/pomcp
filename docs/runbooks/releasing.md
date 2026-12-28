# Release pomcp

Enable releases after you publish the first version on GitHub and npm. Below 1.0, release-please
merges its release pull request when the checks pass. The Main workflow publishes the files tested
on both platforms only on pushes to `main`. To check the packages without publishing, run Main on a
branch or [test them locally](../guides/build.md).

## Enable releases

1. Use the [Main run for `3baa9ff`](https://github.com/zgeoff/pomcp/actions/runs/51914078648) for
   the first npm publish. The GitHub tag `@zgeoff/pomcp@0.1.0` points to that commit. Verify each
   platform's files against its own `SHA256SUMS`. Publish `@zgeoff/pomcp-linux-x64` and
   `@zgeoff/pomcp-win32-x64` from their tested tarballs first. Then use the Linux run's launcher
   tarball for `@zgeoff/pomcp`. Confirm that npm has all three at `0.1.0`. Automation skips this
   version.
2. Restrict the GitHub `release` environment to the `main` branch. Install the release GitHub App.
   Set the App ID in the repository variable `RELEASE_APP_ID` and its private key in the environment
   secret `RELEASE_APP_PRIVATE_KEY`.
3. For each npm package, authorize a GitHub Actions trusted publisher for `zgeoff/pomcp`, workflow
   `main.yml`, environment `release`. Allow direct publishing. Set up the trusted publishers no more
   than two days before the first automated publish because npm expires unused publishers.
4. Set the GitHub repository variable `RELEASE_ENABLED` to `true`. Set it to `false` to pause
   releases on future pushes.

## Check a release

1. After a `fix` or `feat` merges, look for a release pull request. A breaking change below 1.0
   bumps the minor version. Before releasing 1.0, set `merge: false` in `main.yml` to require a
   manual merge.
2. Check that the GitHub release holds both archives and `SHA256SUMS`. If the
   [Main run](../../.github/workflows/main.yml) for the release fails before it tags or uploads
   anything, the next push run that passes ships the release.
3. Download both archives and `SHA256SUMS` from the GitHub release into one folder. Run
   `sha256sum -c SHA256SUMS` there. Expect `OK` for each archive.
4. On npm, check that all three versions match and each package has provenance for the release
   commit. The workflow publishes the launcher after both native packages.

## Recover a partial release

Fix the cause of the failure. In the original push run, rerun the failed jobs. A rebuild can produce
different bytes. The upload job skips matching assets and refuses to overwrite an asset with
different contents. The publish jobs skip published versions.

If an interrupted upload blocks a retry, inspect the asset on GitHub. Remove only an empty upload in
the `starter` state. Never replace a completed asset.

If a publish job skipped a missing package, rerun that publish job and its dependents in the
original run. Rerunning verification alone cannot publish a missing package.

If npm reports a different integrity value, stop and ship a patch. npm cannot replace an existing
version. If npm has yet to list a successful publish, rerun the verification job once the package
appears.

If you can no longer retrieve the tested files from a push run for the release commit, ship a new
patch version. Never move a tag to a later commit.
