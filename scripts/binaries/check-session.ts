import assert from 'node:assert/strict';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { checkJewels } from './check-jewels.ts';
import { checkRepeatedOpens } from './check-repeated-opens.ts';
import type { Release } from './types.ts';

interface Fixture {
  xml: string;
  release: Release;
  other: string;
}

export async function checkSession(
  command: string[],
  directory: string,
  environment: NodeJS.ProcessEnv,
  fixture: Fixture,
) {
  const release = fixture.release;
  const xml = fixture.xml;

  const child = Bun.spawn([...command, 'mcp', '--dir', directory], {
    env: environment,
    cwd: directory,
    stdin: 'pipe',
    stdout: 'pipe',
    stderr: 'inherit',
  });

  const reader = child.stdout.getReader();
  let id = 0;
  let version: string = release.version;

  const request = async (method: string, params: unknown) => {
    id++;

    await child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    await child.stdin.flush();

    let result = '';

    while (!result.endsWith('\n')) {
      const chunk = await reader.read();

      assert.ok(!chunk.done, 'MCP closed');

      result += Buffer.from(chunk.value).toString();
    }

    const reply: unknown = JSON.parse(result);

    assert.ok(
      typeof reply === 'object' &&
        reply !== null &&
        'id' in reply &&
        reply.id === id &&
        'result' in reply,
      result,
    );

    return reply.result;
  };

  const call = (code: string) =>
    request('tools/call', { name: 'pomcp_execute', arguments: { code } });

  const output = async (code: string) => {
    const reply = await call(code);

    assert.ok(
      typeof reply === 'object' && reply !== null && 'structuredContent' in reply,
      JSON.stringify(reply),
    );

    const content = reply.structuredContent;

    assert.ok(
      typeof content === 'object' &&
        content !== null &&
        'output' in content &&
        typeof content.output === 'string',
    );

    assert.ok('game' in content && content.game === release.game);
    assert.ok('pob' in content);
    assert.equal(content.pob, version);

    return content.output;
  };

  const check = async (code: string, expected: string) => {
    const actual = await output(code);

    assert.equal(actual, expected);
  };

  const refused = async (code: string, reason: RegExp) => {
    const result = await call(code);

    assert.match(JSON.stringify(result), reason);

    assert.ok(
      typeof result === 'object' &&
        result !== null &&
        'isError' in result &&
        result.isError === true,
    );
  };

  try {
    await request('initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'pack', version: '1' },
    });

    await child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');

    const list = await request('tools/list', {});

    assert.ok(
      typeof list === 'object' && list !== null && 'tools' in list && Array.isArray(list.tools),
    );

    assert.equal(list.tools.length, 2);

    await check('return pob.builds()', '["Sample"]');

    await check(
      'pob.open("Sample"); function life() return pob.recalculate().Life end; return life()',
      release.life,
    );

    await check(
      'return source(build.SaveDB):match("src/Modules/Build.lua"), search("GetMiscCalculator"):match("src/"), inspect(build.SaveDB):match("Build.lua")',
      'src/Modules/Build.lua\tsrc/\tBuild.lua',
    );

    await check(
      'return io,os,ffi,jit,require,debug,load,loadfile,loadstring,package,getfenv,setfenv,dofile,string.dump,_G.io',
      Array.from({ length: 15 }).fill('nil').join('\t'),
    );

    await check(
      'return examples("GetMiscCalculator")',
      'Upstream tests are unavailable in installed PoB. Use search(pattern).',
    );

    await refused('return read("Builds/Sample.xml")', /unknown source/u);
    await refused('return read("../Settings.xml")', /unknown source/u);
    await refused('error("oops")', /oops/u);
    await refused('pob.load(string.rep("x",2097153))', /2 MiB/u);
    await refused('pob.open(string.rep("x",4097))', /name too long/u);
    await refused('return string.rep("x",2100000)', /output exceeds/u);
    await check('return life()', release.life);

    await check(
      String.raw`ring=new("Item"):Item("Rarity: Normal\nGold Ring\nImplicits: 0\n+60 to maximum Life"); local calc,base=build.calcsTab:GetMiscCalculator();return base.Life,calc({repSlotName="Ring 1",repItem=ring}).Life`,
      `${release.life}\t${release.equipped}`,
    );

    await check('build.itemsTab:AddItem(ring);return life()', release.equipped);
    await refused('pob.propose("../unsafe","notes")', /safe file/u);

    const path = join(directory, 'pomcp', release.game, 'Sample', 'Gold.xml');

    await check('return pob.propose("Gold","Extra life & a ring")', path);
    await refused('pob.propose("Gold","changed")', /unused name/u);

    const proposal = await readFile(path, 'utf8');

    assert.match(proposal, /Extra life &amp; a ring/u);

    const original = join(directory, 'Sample.xml');

    await writeFile(original, `${xml}\n`);
    await check('return pob.changed()', 'true');
    await refused('pob.propose("Stale","notes")', /original changed/u);
    await writeFile(original, xml);
    await check('pob.reload();return pob.changed(),life()', `false\t${release.life}`);

    const nested = join(directory, 'League', 'Sample.xml');

    await mkdir(join(directory, 'League'));
    await rename(original, nested);
    await check('return pob.changed()', 'true');
    await refused('pob.reload()', /Cannot read/u);
    await rename(nested, original);

    await check(
      `local tab=build.compareTab; assert(tab:ImportBuild([==[${proposal}]==],"Gold"));return life(),tab.compareEntries[tab.activeCompareIndex].calcsTab.mainOutput.Life`,
      `${release.life}\t${release.equipped}`,
    );

    await check(`pob.load([==[${proposal}]==]);return life()`, release.equipped);

    const share = deflateSync(proposal).toString('base64url');

    await check(`pob.load("${share}");return life()`, release.equipped);
    await refused('pob.propose("Detached","notes")', /saved build/u);

    const wrong = await readFile(join(directory, 'Other.xml'), 'utf8');

    await refused('pob.open("Other")', /Unknown/u);
    await refused(`pob.load([==[${wrong}]==])`, /Expected/u);
    await refused(`pob.load("${deflateSync(wrong).toString('base64url')}")`, /Expected/u);

    if (release.game === 'PoE1') {
      await check('return type(data.foulbornMap.Abyssus)', 'table');

      await check(
        `local xml = pob.export()
         local spec = xml:match("<Spec .-</Spec>")
         local extra = spec:gsub("3_30","3_30_ruthless") .. spec:gsub("3_30","3_29")
         pob.load((xml:gsub("</Tree>",extra.."</Tree>")))
         local specs = build.treeTab.specList
         return specs[2].treeVersion, specs[3].treeVersion, life()`,
        '3_30_ruthless\t3_29\t120',
      );
    }

    const installation = environment['POMCP_POB_DIR'];

    assert.ok(installation !== undefined);

    const manifest = join(installation, 'manifest.xml');

    const previous = await readFile(manifest, 'utf8');

    const launch = join(installation, 'Launch.lua');

    const source = await readFile(launch);

    await writeFile(launch, 'partial update');
    await check('return pob.version(),life()', `${version}\t${release.equipped}`);
    await request('tools/call', { name: 'pomcp_reset', arguments: {} });
    await refused('return pob.version()', /Cannot verify Launch.lua/u);
    await writeFile(launch, source);

    const replacement = await readFile(join(fixture.other, 'manifest.xml'));

    await writeFile(manifest, replacement);
    await refused('return pob.version()', /Expected PoE/u);

    const updated = Buffer.concat([
      Buffer.from('#@ Updated\r\n'),
      source.subarray(source.indexOf(10) + 1),
    ]);

    const beta = '0.29.0-abc123def';

    const current = previous
      .replace(`number="${version}"`, `number="${beta}"`)
      .replace(Bun.SHA1.hash(source, 'hex'), Bun.SHA1.hash(updated, 'hex'));

    await writeFile(launch, updated);
    await writeFile(manifest, current);

    version = beta;

    await check('return life,build,pob.version()', `nil\tnil\t${beta}`);
    await check('return read("Launch.lua",1,1):match("Updated")', 'Updated');
    await writeFile(launch, source);
    await writeFile(manifest, previous);
    await check('return pob.version(),read("Launch.lua",1,1):match("Updated")', `${beta}\tUpdated`);
    await refused('while true do end', /Time limit/u);

    version = release.version;

    await check(
      'return pob.version(),read("Launch.lua",1,1):match("SimpleGraphic")',
      `${version}\tSimpleGraphic`,
    );

    await refused(
      'pob.open("Sample");local save=build.SaveDB;build.SaveDB=function(self,name) local text=save(self,name); self.SaveDB=save; pob.reload();return text end;pob.propose("Reentrant","test")',
      /Source changed during export/u,
    );

    if (release.game === 'PoE1') {
      await check(
        'return read("TreeData/3_30/tree.lua",1,1):match("automatically generated")',
        'automatically generated',
      );

      await refused('return read("Data/TimelessJewelData/LethalPride.zip")', /unknown source/u);

      await check(
        'local first=#search("NoSuchNameInPoB_12345"); data.readLUT(1234,37078,1); return first,#search("NoSuchNameInPoB_67890")',
        '0\t0',
      );

      await checkJewels(directory, check);
      await refused('pob.load((pob.export():gsub("3_30","9_99")))', /compatible build/u);

      await refused(
        `data.timelessJewelLUTs[11].data = ""
         return pcall(data.readAbyssJewelLUT,1234,6230,11,{[55906]=true})`,
        /Timeless Jewel/u,
      );

      await refused('return pob.version()', /Timeless Jewel/u);
      await request('tools/call', { name: 'pomcp_reset', arguments: {} });

      const part = join(installation, 'Data', 'TimelessJewelData', 'GloriousVanity.zip.part1');
      const missing = join(directory, 'part1');

      await rename(part, missing);
      await check('pob.open("Sample"); return pob.recalculate().Life', release.life);

      await refused(
        `build.spec:AllocNode(build.spec.nodes[6230])
         local item = new("Item"):Item([[Rarity: Unique
Glorious Vanity
Timeless Jewel
Limited to: 1 Historic
Radius: Large
Implicits: 0
Bathed in the blood of 1234 sacrificed in the name of Doryani
Passives in radius are Conquered by the Vaal
Historic]])
         build.itemsTab:AddItem(item, true)
         build.treeTab:CopyTree(1, "Vanity").jewels[6230] = item.id
         return pcall(pob.propose, "Incomplete", "missing part")`,
        /Timeless Jewel/u,
      );

      await rename(missing, part);
      await refused('return pob.version()', /Timeless Jewel/u);
      await request('tools/call', { name: 'pomcp_reset', arguments: {} });
      await checkRepeatedOpens(directory, output);
    }
  } finally {
    await child.stdin.end();

    const status = await child.exited;

    assert.equal(status, 0);
  }
}
