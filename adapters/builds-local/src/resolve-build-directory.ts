import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { parseXML } from './parse-xml.ts';

export function resolveBuildDirectory(home: string, override?: string) {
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
    throw new Error('Set --dir to the Builds folder.');
  }

  const settings = join(folder, 'Settings.xml');

  if (existsSync(settings)) {
    const file = lstatSync(settings);

    if (!file.isFile() || file.size > 4_194_304) {
      throw new Error('Cannot read Settings.xml. Set --dir.');
    }

    const config = parseXML(readFileSync(settings, 'utf8'));

    if (!config) {
      throw new Error('Invalid PoE2 Settings.xml. Set --dir.');
    }

    if (config.directory !== undefined && config.directory !== '') {
      if (!isAbsolute(config.directory) || /^[\\/]{2}/u.test(config.directory)) {
        throw new Error('Set --dir to a local Builds folder.');
      }

      return resolve(config.directory);
    }
  }

  return join(folder, 'Builds');
}
