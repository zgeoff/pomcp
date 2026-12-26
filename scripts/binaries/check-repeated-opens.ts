import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const vanity = `<Item id="1">Rarity: Unique
Glorious Vanity
Timeless Jewel
Limited to: 1 Historic
Radius: Large
Implicits: 0
Bathed in the blood of 1234 sacrificed in the name of Doryani
Passives in radius are Conquered by the Vaal
Historic
</Item>`;

const pride = `<Item id="2">Rarity: Unique
Lethal Pride
Timeless Jewel
Limited to: 1 Historic
Radius: Large
Implicits: 0
Commanded leadership over 12483 warriors under Kaom
Passives in radius are Conquered by the Karui
Historic
</Item>`;

const hubris = `<Item id="3">Rarity: Unique
Elegant Hubris
Timeless Jewel
Limited to: 1 Historic
Radius: Large
Implicits: 0
Commissioned 12840 coins to commemorate Cadiro
Passives in radius are Conquered by the Eternal Empire
Historic
</Item>`;

const dominion = `<Item id="3">Rarity: Unique
Baleful Dominion
Hypnotic Eye Jewel
Limited to: 1 Historic
Implicits: 0
Subjugating 1234 souls in the thrall of Kurgal
Passives affected are Conquered by the Abyssal
Historic
</Item>`;

export async function checkRepeatedOpens(
  directory: string,
  output: (code: string) => Promise<string>,
) {
  const saves = [
    { items: vanity + pride, version: '3_29', expected: '1080\t252\tCult of Chaos' },
    { items: hubris, version: '3_28', expected: '1092\t252\tWith Eyes Open' },
    { items: hubris, version: '3_27', expected: '1104\t252\tWith Eyes Open' },
    { items: '', version: '3_26', expected: '1130\t272\tPath of the Savant' },
    { items: '', version: '3_25', expected: '1142\t272\tPath of the Savant' },
    { items: hubris, version: '3_24', expected: '1140\t252\tWith Eyes Open' },
  ];

  // Switch historical versions between saves before loading an Abyss table.
  const fixtures = [
    ...saves.map((save, index) => ({
      level: 81 + index,
      items: save.items,
      versions: ['3_29', ...Array.from({ length: 5 }, () => save.version)],
    })),
    { level: 85, items: '', versions: ['3_29', '3_29', '3_28', '3_27', '3_26', '3_25'] },
    { level: 86, items: dominion, versions: ['3_29', '3_24', '3_23', '3_22', '3_21', '3_20'] },
  ];

  for (const [index, { level, items, versions }] of fixtures.entries()) {
    // Six Scion paths to the same socket, with different adjacent passives.
    const trees = [42_731, 14_182, 48_423, 37_690, 5560, 63_845].map((node, variant) => {
      const jewel = index === 0 ? 1 + (variant % 2) : 3;
      const socket = items === '' ? '' : `<Socket nodeId="6230" itemId="${jewel}"/>`;

      return `<Spec classId="0" ascendClassId="0" treeVersion="${versions[variant]}"
        nodes="37078,6230,2151,8643,58833,55906,55373,38048,22497,${node}">
        <Sockets>${socket}</Sockets>
      </Spec>`;
    });

    await writeFile(
      join(directory, `0${index + 1}.xml`),
      `<PathOfBuilding>
        <Build level="${level}" targetVersion="3_0" characterLevelAutoMode="false"/>
        <Tree activeSpec="1">${trees.join('')}</Tree>
        <Items activeItemSet="1">
          ${items}
          <Item id="4">Rarity: Normal
Gold Ring
Implicits: 0
+60 to maximum Life
+30 to maximum Energy Shield
</Item>
          <ItemSet id="1"><Slot name="Ring 1" itemId="4"/></ItemSet>
        </Items>
        <Skills activeSkillSet="1"><SkillSet id="1">
          <Skill enabled="true"><Gem nameSpec="Fireball" level="20" quality="20"/></Skill>
          <Skill enabled="true"><Gem nameSpec="Discipline" level="20" quality="20"/></Skill>
        </SkillSet></Skills>
      </PathOfBuilding>`,
    );
  }

  // Keep a refused call in the sequence so the failure identifies the save or batch.
  const record = async (step: string, code: string) => {
    try {
      return await output(code);
    } catch (error) {
      return { step, error };
    }
  };

  const results = [];

  for (let round = 0; round < 3; round++) {
    for (const index of saves.keys()) {
      const result = await record(
        `round ${round + 1}, save 0${index + 1}`,
        `pob.open("0${index + 1}")
           local out = pob.recalculate()
           opens = (opens or 0) + 1
           return opens, #build.treeTab.specList, #build.skillsTab.socketGroupList,
                  out.Life, out.EnergyShield, build.spec.nodes[37078].dn`,
      );

      results.push(result);
    }
  }

  assert.deepEqual(
    results,
    [...saves, ...saves, ...saves].map((save, index) => `${index + 1}\t6\t2\t${save.expected}`),
  );

  const historical = await output(
    'build.treeTab:SetActiveSpec(2); return build.spec.treeVersion, build.spec.nodes[37078].dn',
  );

  assert.equal(historical, '3_24\tWith Eyes Open');

  const plain = await output(
    'pob.open("07"); local out = pob.recalculate(); return out.Life, out.EnergyShield',
  );

  const abyss = await output(
    'pob.open("08"); local out = pob.recalculate(); return out.Life, out.EnergyShield',
  );

  assert.equal(plain, '1142\t272');
  assert.equal(abyss, '1150\t257');

  // Recalculate one build repeatedly without another open to trigger cleanup.
  const reopened = await output('pob.open("01"); return build.spec.treeVersion');

  assert.equal(reopened, '3_29');

  const batches = [];

  for (let batch = 0; batch < 9; batch++) {
    const result = await record(
      `recalculation batch ${batch + 1}`,
      `local out
       for i = 1, 20 do out = pob.recalculate() end
       return out.Life, out.EnergyShield, build.spec.nodes[37078].dn`,
    );

    batches.push(result);
  }

  assert.deepEqual(
    batches,
    Array.from({ length: 9 }, () => '1080\t252\tCult of Chaos'),
  );
}
