export function buildMockManifest(version = '1.2.3') {
  const hash = Bun.SHA1.hash('return true\r\n', 'hex');

  const names = [
    'Launch.lua',
    'Modules/Build.lua',
    'Classes/Item.lua',
    'Data/Global.lua',
    'TreeData/0_5/tree.lua',
    'lua/dkjson.lua',
  ];

  const files = names.map((name) => `<File sha1="${hash}" name="${name}"/>`).join('');
  const xml = `<PoBVersion><Version number="${version}"/><Source part="default" url="https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/{branch}/"/>${files}</PoBVersion>`;

  return { xml, names, hash };
}
