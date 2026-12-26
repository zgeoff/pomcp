import type { Game } from '@pomcp/session';

export function buildMockManifest(version = '1.2.3', game: Game = 'PoE2') {
  const hash = Bun.SHA1.hash('return true\r\n', 'hex');

  const names = [
    'Launch.lua',
    'Modules/Build.lua',
    'Classes/Item.lua',
    'Data/Global.lua',
    game === 'PoE1' ? 'TreeData/3_30/tree.lua' : 'TreeData/0_5/tree.lua',
    'lua/dkjson.lua',
  ];

  if (game === 'PoE1') {
    names.push('Data/ModFoulbornMap.jsonc');
  }

  const suffix = game === 'PoE1' ? '' : '-PoE2';
  const files = names.map((name) => `<File sha1="${hash}" name="${name}"/>`).join('');
  const xml = `<PoBVersion><Version number="${version}"/><Source part="default" url="https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding${suffix}/{branch}/"/>${files}</PoBVersion>`;

  return { xml, names, hash };
}
