import type { Game } from '@pomcp/session';
import { SaxesParser } from 'saxes';

const foulborn = 'Data/ModFoulbornMap.jsonc';
const folders = ['Modules/', 'Classes/', 'Data/', 'TreeData/', 'lua/'];

const jewelArchive =
  /^Data\/TimelessJewelData\/(?:GloriousVanity|LethalPride|BrutalRestraint|MilitantFaith|ElegantHubris|HeroicTragedy|Abyss(?:Tecrod|Ulaman|Kurgal|Amanamu|Zorath))\.zip(?:\.part\d+)?$/u;

export function parseManifest(text: string) {
  const jewels = new Map<string, string | null>();
  const files = new Map<string, string>();

  let version: string | undefined;
  let game: Game | undefined;
  let hasDefault = false;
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
    } else if (name === 'Source') {
      const source = parseGame(attributes['url'] ?? '');

      if (attributes['part'] === 'default') {
        valid &&= !hasDefault;
        hasDefault = true;
      }

      game ??= source;
      valid &&= source !== undefined && source === game;
    } else if (name === 'File') {
      const path = attributes['name'];
      const hash = attributes['sha1'];

      if (path === undefined) {
        return;
      }

      const jewel = jewelArchive.test(path);

      if (!jewel && path !== foulborn && !path.endsWith('.lua')) {
        return;
      }

      const verified = hash !== undefined && /^[a-f0-9]{40}$/u.test(hash);

      if (jewel) {
        // Keep a bad entry so it cannot turn a split archive into a shorter valid one.
        const checksum = verified && isSource(path) && !jewels.has(path) ? hash : null;

        jewels.set(path, checksum);

        return;
      }

      if (!isSource(path) || files.has(path) || !verified) {
        valid = false;

        return;
      }

      files.set(path, hash);
    }
  });

  try {
    parser.write(text).close();
  } catch {
    return null;
  }

  if (
    !valid ||
    jewels.size > 11 * 8 ||
    !hasDefault ||
    game === undefined ||
    (game === 'PoE2' && files.has(foulborn)) ||
    version === undefined ||
    !/^\d+\.\d+\.\d+(?:-[a-f0-9]{7,40})?$/u.test(version) ||
    files.size > 4096 ||
    !files.has('Launch.lua') ||
    !files.has('lua/dkjson.lua') ||
    !folders.every((folder) => [...files.keys()].some((path) => path.startsWith(folder)))
  ) {
    return null;
  }

  if (game !== 'PoE1') {
    jewels.clear();
  }

  return { game, version, files, jewels };
}

const upstream = 'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding';

function parseGame(url: string): Game | undefined {
  if (url.startsWith(`${upstream}/{branch}/`)) {
    return 'PoE1';
  }

  return url.startsWith(`${upstream}-PoE2/{branch}/`) ? 'PoE2' : undefined;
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
