import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function checkJewels(
  directory: string,
  check: (code: string, expected: string) => Promise<void>,
) {
  await check(
    `pob.open("Sample")
     build.characterLevelAutoMode = false
     local spec = build.spec
     spec:AllocNode(spec.nodes[6230])
     spec:AllocNode(spec.nodes[37078])
     function measure()
       local out = pob.recalculate()
       local node = build.spec.nodes[37078]
       return out.Life, out.Str, out.Dex, out.Mana, out.ChaosResist, out.FireResist, node.dn, node.sd[#node.sd]
     end
     function equip(raw)
       local item = new("Item"):Item(raw)
       build.itemsTab:AddItem(item, true)
       build.itemsTab.sockets[6230]:SetSelItemId(item.id)
       return measure()
     end
     return measure()`,
    '74\t25\t20\t82\t-60\t-60\tPath of the Savant\t+20 to Intelligence',
  );

  // Reference outputs from PoB v2.69.1's headless wrapper with its own file loader and zlib.
  for (const [name, seed, faction, expected] of [
    [
      'Glorious Vanity',
      'Bathed in the blood of 1234 sacrificed in the name of Doryani',
      'Vaal',
      '60\t20\t20\t50\t-46\t-60\tCult of Chaos\t+14% to Chaos Resistance',
    ],
    [
      'Lethal Pride',
      'Commanded leadership over 12483 warriors under Kaom',
      'Karui',
      '86\t49\t20\t82\t-60\t-40\tPath of the Savant\t+20% to Fire Resistance',
    ],
    [
      'Brutal Restraint',
      'Denoted service of 2345 dekhara in the akhara of Asenath',
      'Maraketh',
      '74\t25\t44\t82\t-60\t-60\tPath of the Savant\t10% increased Flask Charges gained',
    ],
    [
      'Militant Faith',
      'Carved to glorify 3456 new faithful converted by High Templar Avarius',
      'Templar',
      '74\t25\t20\t82\t-60\t-60\tPath of the Savant\t+5 to Devotion',
    ],
    [
      'Heroic Tragedy',
      'Remembrancing 4567 songworthy deeds by the line of Vorana',
      'Kalguur',
      '74\t25\t20\t52\t-60\t-60\tMagic Faith\t8% increased maximum Energy Shield',
    ],
    [
      'Elegant Hubris',
      'Commissioned 12840 coins to commemorate Cadiro',
      'Eternal Empire',
      '60\t20\t20\t50\t-23\t-60\tWith Eyes Open\t+37% to Chaos Resistance',
    ],
  ] as const) {
    await check(
      `return equip([[Rarity: Unique
${name}
Timeless Jewel
Limited to: 1 Historic
Radius: Large
Implicits: 0
${seed}
Passives in radius are Conquered by the ${faction}
Historic]])`,
      expected,
    );
  }

  await check(
    `local specs = build.treeTab.specList
     for id, title in ipairs({"Vanity", "Pride"}) do
       local spec = new("PassiveSpec"):PassiveSpec(build, build.spec.treeVersion)
       spec:RestoreUndoState(build.spec:CreateUndoState())
       spec.title, spec.jewels[6230] = title, id
       table.insert(specs, spec)
     end
     return #specs`,
    '3',
  );

  const path = join(directory, 'pomcp', 'PoE1', 'Sample', 'Jewels.xml');

  await check('return pob.propose("Jewels", "Compare seeds")', path);

  const xml = await readFile(path, 'utf8');

  await check(
    `pob.load([==[${xml}]==])
     local items = build.itemsTab
     return #items.itemOrderList, items.items[build.spec.jewels[6230]].title, measure()`,
    '6\tElegant Hubris\t60\t20\t20\t50\t-23\t-60\tWith Eyes Open\t+37% to Chaos Resistance',
  );

  await check(
    'build.treeTab:SetActiveSpec(2); return measure()',
    '60\t20\t20\t50\t-46\t-60\tCult of Chaos\t+14% to Chaos Resistance',
  );

  await check(
    'build.treeTab:SetActiveSpec(3); return measure()',
    '86\t49\t20\t82\t-60\t-40\tPath of the Savant\t+20% to Fire Resistance',
  );

  for (const [name, base, seed, expected] of [
    [
      'Festering Vengeance',
      'Murderous',
      'Subjugating 1234 souls in the thrall of Tecrod',
      '60\t20\t30\t88\t-60\t-60\tPath of the Savant\tAdds 9 to 15 Chaos Damage to Attacks',
    ],
    [
      'Extinguishing Grasp',
      'Searching',
      'Subjugating 1234 souls in the thrall of Ulaman',
      '60\t20\t28\t88\t-60\t-60\tPath of the Savant\t9 to 17 Added Fire Damage with Wand Attacks',
    ],
    [
      'Baleful Dominion',
      'Hypnotic',
      'Subjugating 1234 souls in the thrall of Kurgal',
      '70\t20\t29\t80\t-60\t-60\tPath of the Savant\t14 to 19 Added Spell Fire Damage while wielding a Two Handed Weapon',
    ],
    [
      'Destructive Aspiration',
      'Ghastly',
      'Subjugating 1234 souls in the thrall of Amanamu',
      '63\t27\t20\t83\t-60\t-60\tPath of the Savant\t6% increased Cast Speed if a Minion has been Killed Recently',
    ],
    [
      'Reclaimed Malevolence',
      'Assembled',
      'Binding 1234 souls to phylacteries to sustain Zorath',
      '63\t26\t20\t85\t-60\t-60\tPath of the Savant\t+20 to Intelligence',
    ],
  ] as const) {
    await check(
      `return equip([[Rarity: Unique
${name}
${base} Eye Jewel
Limited to: 1 Historic
Implicits: 0
${seed}
Passives affected are Conquered by the Abyssal
Historic]])`,
      expected,
    );
  }

  await check(
    'return data.timelessJewelLUTs[1] == nil, data.timelessJewelLUTs[11] ~= nil',
    'true\ttrue',
  );

  await check(
    'build.itemsTab.sockets[6230]:SetSelItemId(1); return data.timelessJewelLUTs[11] == nil, measure()',
    'true\t60\t20\t20\t50\t-46\t-60\tCult of Chaos\t+14% to Chaos Resistance',
  );

  await check(
    'build.itemsTab.sockets[6230]:SetSelItemId(11); return measure()',
    '63\t26\t20\t85\t-60\t-60\tPath of the Savant\t+20 to Intelligence',
  );
}
