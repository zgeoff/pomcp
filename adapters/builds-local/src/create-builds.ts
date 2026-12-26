import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import type { Build, Builds, Refusal } from '@pomcp/session';
import { isSafeName } from './is-safe-name.ts';
import { parseXML } from './parse-xml.ts';

const limitBytes = 2_097_152;

export function createBuilds(directory: string): Builds {
  const root = resolve(directory);

  const list = () => {
    try {
      if (!safeFolder(root)) {
        return refuse('Use --dir with a local Builds folder without links.');
      }

      const names: string[] = [];

      scan(root, '', names);

      const nested = new Set(
        names.filter((path) => path.includes('/')).map((path) => basename(path)),
      );

      return names.map((name) => (nested.has(name) ? `./${name}` : name)).toSorted();
    } catch {
      return refuse('Cannot list Builds. Check --dir and folder permissions.');
    }
  };

  const open = (name: string): Build | Refusal => {
    const names = list();

    if (!Array.isArray(names)) {
      return names;
    }

    const target = name.replace(/\.xml$/iu, '');

    const matches = names.filter(
      (path) => path === target || (!target.includes('/') && basename(path) === target),
    );

    const [selected] = matches;

    if (selected === undefined) {
      return refuse('Unknown build. Use pob.builds() to see saved names.');
    }

    if (matches.length > 1) {
      return refuse(`Ambiguous build. Use a folder and name: ${matches.slice(0, 8).join(', ')}`);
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

      if (parseXML(xml)?.build !== true) {
        return refuse('Expected saved PoE2 XML with a Build section.');
      }

      return { kind: 'saved', name: selected, xml };
    } catch {
      return refuse('Cannot read the saved build. Check the original and reopen it.');
    }
  };

  return {
    list,
    open,
    decode,
    propose(source, name, xml) {
      if (!isSafeName(name) || !isSafeName(basename(source.name))) {
        return refuse('Use a single safe file name without an extension or path.');
      }

      if (Buffer.byteLength(xml) > limitBytes || parseXML(xml)?.build !== true) {
        return refuse('Expected PoE2 XML under 2 MiB.');
      }

      const current = open(source.name);

      if (
        current.kind === 'refused' ||
        current.name !== source.name ||
        current.xml !== source.xml
      ) {
        return refuse('The original changed. Call pob.reload() and repeat the experiment.');
      }

      try {
        const folder = join(root, 'pomcp', basename(source.name));

        for (const path of [join(root, 'pomcp'), folder]) {
          if (!existsSync(path)) {
            mkdirSync(path);
          }

          if (!safeFolder(path)) {
            return refuse('Proposal folders cannot be links.');
          }
        }

        const path = join(folder, `${name}.xml`);

        writeFileSync(path, xml, { flag: 'wx', mode: 0o600 });

        return path;
      } catch {
        return refuse('Cannot create proposal. Check permissions or choose an unused name.');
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

function scan(folder: string, prefix: string, names: string[]) {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (!isSafeName(entry.name) || entry.isSymbolicLink()) {
      continue;
    }

    if (entry.isDirectory() && (prefix || entry.name.toLowerCase() !== 'pomcp')) {
      scan(join(folder, entry.name), `${prefix + entry.name}/`, names);
    }

    if (entry.isFile() && entry.name.endsWith('.xml') && isSafeName(entry.name.slice(0, -4))) {
      names.push(prefix + entry.name.slice(0, -4));
    }
  }
}

function decode(text: string) {
  try {
    const xml = text.trimStart().startsWith('<')
      ? text
      : inflateSync(Buffer.from(text, 'base64url'), { maxOutputLength: limitBytes }).toString(
          'utf8',
        );

    if (Buffer.byteLength(xml) <= limitBytes && parseXML(xml)?.build === true) {
      return xml;
    }
  } catch {
    return refuse('Invalid or oversized PoE2 share code.');
  }

  return refuse('Expected PoE2 XML under 2 MiB.');
}
