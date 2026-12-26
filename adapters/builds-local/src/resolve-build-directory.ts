import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { parseXML } from './parse-xml.ts';

export function resolveBuildDirectory(home: string, override?: string) {
  try {
    return resolveFolder(home, override);
  } catch {
    return { kind: 'refused' as const, message: 'Cannot read Settings.xml. Set --dir.' };
  }
}

function resolveFolder(home: string, override?: string) {
  if (override !== undefined) {
    return resolve(override);
  }

  const documents = [join(home, 'Documents'), join(home, 'OneDrive', 'Documents')];
  const folders = documents.map((path) => join(path, 'Path of Building (PoE2)'));

  const folder =
    folders.find((path) => existsSync(join(path, 'Settings.xml'))) ??
    folders.find((path) => existsSync(join(path, 'Builds'))) ??
    folders[0];

  if (folder === undefined) {
    return { kind: 'refused' as const, message: 'Set --dir to the Builds folder.' };
  }

  const settings = join(folder, 'Settings.xml');

  if (existsSync(settings)) {
    const file = lstatSync(settings);

    if (!file.isFile() || file.size > 4_194_304) {
      return { kind: 'refused' as const, message: 'Cannot read Settings.xml. Set --dir.' };
    }

    const config = parseXML(readFileSync(settings, 'utf8'));

    if (!config) {
      return { kind: 'refused' as const, message: 'Invalid PoE2 Settings.xml. Set --dir.' };
    }

    if (config.directory !== undefined && config.directory !== '') {
      if (!isAbsolute(config.directory) || /^[\\/]{2}/u.test(config.directory)) {
        return { kind: 'refused' as const, message: 'Set --dir to a local Builds folder.' };
      }

      return resolve(config.directory);
    }
  }

  return join(folder, 'Builds');
}
