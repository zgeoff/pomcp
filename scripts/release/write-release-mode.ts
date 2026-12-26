import assert from 'node:assert/strict';
import { appendFile } from 'node:fs/promises';
import { $ } from 'bun';
import versions from '../../.release-please-manifest.json';
import { name, version } from '../../packages/pomcp/package.json';
import { pickReleaseMode } from './pick-release-mode.ts';

const output = process.env['GITHUB_OUTPUT'];

assert.ok(output !== undefined && output !== '');
assert.equal(versions['.'], version);

const previous: unknown =
  version === '0.1.0' ? versions : await $`git show HEAD^:.release-please-manifest.json`.json();

assert.ok(typeof previous === 'object' && previous !== null && '.' in previous);
assert.ok(typeof previous['.'] === 'string');

const tags = await $`git tag --merged HEAD --list ${name}@${version}`.text();

const mode = pickReleaseMode(version, previous['.'], tags !== '');

process.stdout.write(`Release mode for ${name}@${version}: ${mode}\n`);

await appendFile(output, `mode=${mode}\n`);
