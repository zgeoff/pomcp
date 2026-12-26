import {
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  rmdirSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { opendir } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { setImmediate as yieldToLoop } from 'node:timers/promises';
import { inflateSync } from 'node:zlib';
import type { Build, Builds, Game, Refusal } from '@pomcp/session';
import { isSafeName } from './is-safe-name.ts';
import { parseXML } from './parse-xml.ts';

const limitBytes = 2_097_152;

export function createBuilds(directory: string, game: Game): Builds {
  const root = resolve(directory);

  const list = async (signal?: AbortSignal) => {
    try {
      if (!safeFolder(root)) {
        return refuse('Use --dir with a local Builds folder without links.');
      }

      const names: string[] = [];

      const entries = await scan(root, '', { names, signal }, 4096);

      if (entries < 0) {
        return refuse('Select a smaller Builds folder with --dir.');
      }

      const valid: string[] = [];

      for (const name of names) {
        signal?.throwIfAborted();

        if (read(name).kind === 'saved') {
          valid.push(name);
        }

        await yieldToLoop();
      }

      const nested = new Set(
        valid.filter((path) => path.includes('/')).map((path) => basename(path)),
      );

      return valid.map((name) => (nested.has(name) ? `./${name}` : name)).toSorted();
    } catch {
      return refuse('Cannot list Builds. Check --dir and folder permissions.');
    }
  };

  const open = async (name: string, signal?: AbortSignal): Promise<Build | Refusal> => {
    const names = await list(signal);

    if (!Array.isArray(names)) {
      return names;
    }

    const target = names.includes(name) ? name : name.replace(/\.xml$/iu, '');

    const matches = names.filter(
      (path) => path === target || (!target.includes('/') && basename(path) === target),
    );

    const [selected] = matches;

    if (selected === undefined) {
      return refuse(`Unknown ${game} build. Use pob.builds() to see saved names.`);
    }

    if (matches.length > 1) {
      return refuse(`Ambiguous build. Use a folder and name: ${matches.slice(0, 8).join(', ')}`);
    }

    return read(selected.replace(/^\.\//u, ''));
  };

  const read = (selected: string): Build | Refusal => {
    const parts = selected.split('/');

    if (parts.some((part) => !isSafeName(part)) || parts[0]?.toLowerCase() === 'pomcp') {
      return refuse('Unknown saved build.');
    }

    try {
      const path = join(root, `${selected}.xml`);
      const file = lstatSync(path);

      if (
        !file.isFile() ||
        file.nlink !== 1 ||
        file.size > limitBytes ||
        realpathSync(path) !== path
      ) {
        return refuse('Use a regular XML file under 2 MiB without links.');
      }

      const xml = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
        readFileSync(path),
      );

      if (parseXML(xml, game)?.build !== true) {
        return refuse(`Expected saved ${game} XML with a Build section.`);
      }

      return { kind: 'saved', name: selected, xml };
    } catch {
      return refuse('Cannot read the saved build. Check the original and reopen it.');
    }
  };

  return {
    list,
    open,
    read,
    decode: (text) => decode(text, game),
    propose(source, name, xml) {
      if (!isSafeName(name) || !isSafeName(basename(source.name))) {
        return refuse('Use a single safe file name without an extension or path.');
      }

      if (Buffer.byteLength(xml) > limitBytes || parseXML(xml, game)?.build !== true) {
        return refuse(`Expected ${game} XML under 2 MiB.`);
      }

      const stale = refuse('The original changed. Call pob.reload() and repeat the experiment.');

      const unchanged = () => {
        const current = read(source.name);

        return current.kind === 'saved' && current.xml === source.xml;
      };

      if (!unchanged()) {
        return stale;
      }

      try {
        const proposals = join(root, 'pomcp');
        const variants = join(proposals, game);
        const folder = join(variants, basename(source.name));

        for (const path of [proposals, variants, folder]) {
          if (!existsSync(path)) {
            mkdirSync(path);
          }

          if (!safeFolder(path)) {
            return refuse('Proposal folders cannot be links.');
          }
        }

        const path = join(folder, `${name}.xml`);
        const temporary = mkdtempSync(join(folder, '.pomcp-'));
        const staged = join(temporary, 'variant');

        try {
          writeFileSync(staged, xml, { flag: 'wx', mode: 0o600 });

          if (!unchanged()) {
            return stale;
          }

          linkSync(staged, path);

          if (!unchanged()) {
            if (lstatSync(path, { bigint: true }).ino === lstatSync(staged, { bigint: true }).ino) {
              unlinkSync(path);
            }

            return stale;
          }

          return path;
        } finally {
          try {
            rmSync(staged, { force: true });
            rmdirSync(temporary);
          } catch {
            // A cleanup failure cannot undo a completed link or change its outcome.
          }
        }
      } catch {
        return refuse(
          'Cannot create proposal. Check hard-link support and permissions or choose an unused name.',
        );
      }
    },
  };
}

function safeFolder(path: string) {
  return !/^[\\/]{2}/u.test(path) && lstatSync(path).isDirectory() && realpathSync(path) === path;
}

function refuse(message: string): Refusal {
  return { kind: 'refused', message };
}

interface Inventory {
  names: string[];
  signal: AbortSignal | undefined;
}

async function scan(
  folder: string,
  prefix: string,
  inventory: Inventory,
  budget: number,
): Promise<number> {
  if (prefix.split('/').length > 25) {
    return -1;
  }

  let remaining = budget;

  const directory = await opendir(folder);

  for await (const entry of directory) {
    inventory.signal?.throwIfAborted();
    remaining--;

    if (remaining < 0) {
      return -1;
    }

    if (!isSafeName(entry.name) || entry.isSymbolicLink()) {
      continue;
    }

    if (entry.isDirectory() && (prefix || entry.name.toLowerCase() !== 'pomcp')) {
      remaining = await scan(
        join(folder, entry.name),
        `${prefix}${entry.name}/`,
        inventory,
        remaining,
      );

      if (remaining < 0) {
        return -1;
      }
    }

    if (entry.isFile() && entry.name.endsWith('.xml') && isSafeName(entry.name.slice(0, -4))) {
      inventory.names.push(prefix + entry.name.slice(0, -4));
    }
  }

  return remaining;
}

function decode(text: string, game: Game) {
  try {
    const xml = text.trimStart().startsWith('<')
      ? text
      : inflateSync(Buffer.from(text, 'base64url'), { maxOutputLength: limitBytes }).toString(
          'utf8',
        );

    if (Buffer.byteLength(xml) <= limitBytes && parseXML(xml, game)?.build === true) {
      return xml;
    }
  } catch {
    return refuse(`Invalid or oversized ${game} share code.`);
  }

  return refuse(`Expected ${game} XML under 2 MiB.`);
}
