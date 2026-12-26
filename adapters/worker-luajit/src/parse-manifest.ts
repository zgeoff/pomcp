import { SaxesParser } from 'saxes';

const folders = ['Modules/', 'Classes/', 'Data/', 'TreeData/', 'lua/'];

export function parseManifest(text: string) {
  const files = new Map<string, string>();

  let version: string | undefined;
  let supported = false;
  let valid = true;
  let depth = 0;

  const parser = new SaxesParser();

  parser.on('doctype', () => {
    valid = false;
  });

  parser.on('closetag', () => {
    depth--;
  });

  parser.on('opentag', (tag) => {
    const name = tag.name;
    const attributes = tag.attributes;

    depth++;

    if (depth === 1) {
      valid &&= name === 'PoBVersion';
    } else if (depth !== 2) {
      valid = false;
    } else if (name === 'Version') {
      valid &&= version === undefined;
      version = attributes['number'];
    } else if (name === 'Source' && attributes['part'] === 'default') {
      supported =
        attributes['url']?.includes('/PathOfBuildingCommunity/PathOfBuilding-PoE2/') === true;
    } else if (name === 'File') {
      const path = attributes['name'];
      const hash = attributes['sha1'];

      if (path?.endsWith('.lua') === true) {
        if (
          !isSource(path) ||
          files.has(path) ||
          hash === undefined ||
          !/^[a-f0-9]{40}$/u.test(hash)
        ) {
          valid = false;

          return;
        }

        files.set(path, hash);
      }
    }
  });

  try {
    parser.write(text).close();
  } catch {
    return null;
  }

  if (
    !valid ||
    !supported ||
    version === undefined ||
    !/^\d+\.\d+\.\d+$/u.test(version) ||
    files.size > 4096 ||
    !files.has('Launch.lua') ||
    !files.has('lua/dkjson.lua') ||
    !folders.every((folder) => [...files.keys()].some((path) => path.startsWith(folder)))
  ) {
    return null;
  }

  return { version, files };
}

const roots = new Set([
  'GameVersions.lua',
  'Launch.lua',
  'LaunchServer.lua',
  'UpdateApply.lua',
  'UpdateCheck.lua',
]);

function isSource(path: string) {
  const parts = path.split('/');

  return (
    roots.has(path) ||
    (path.length <= 240 &&
      parts.length <= 8 &&
      folders.some((folder) => path.startsWith(folder)) &&
      parts.every(
        (part) =>
          /^[\w-]+(?:\.[\w-]+)*$/u.test(part) &&
          !/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/iu.test(part),
      ))
  );
}
