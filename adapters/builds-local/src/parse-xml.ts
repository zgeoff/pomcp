import type { Game } from '@pomcp/session';
import { SaxesParser } from 'saxes';

export function parseXML(text: string, game: Game) {
  let root = '';
  let directory: string | undefined;
  let depth = 0;
  let build = false;
  let valid = true;

  const parser = new SaxesParser();

  parser.on('doctype', () => {
    valid = false;
  });

  parser.on('opentag', (tag) => {
    if (depth === 0) {
      root = tag.name;
    }

    if (depth === 1 && tag.name === 'Misc') {
      directory = tag.attributes['buildPath'];
    }

    if (depth === 1 && tag.name === 'Build') {
      build = true;
    }

    depth++;
  });

  parser.on('closetag', () => {
    depth--;
  });

  try {
    parser.write(text).close();
  } catch {
    return null;
  }

  if (!valid || root !== (game === 'PoE1' ? 'PathOfBuilding' : 'PathOfBuilding2')) {
    return null;
  }

  return { build, directory };
}
