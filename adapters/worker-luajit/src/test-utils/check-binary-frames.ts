import assert from 'node:assert/strict';
import { join } from 'node:path';
import { encodeHostFrame } from '../encode-host-frame.ts';
import frames from '../frames.json';
import { script } from '../script.ts';

export async function checkBinaryFrames(executable: string, folder: string) {
  const json = await Bun.file(join(folder, 'lua', 'dkjson.lua')).bytes();

  const binary = frames.binary;

  const wrapper = `launch, build = {}, {}
    data = {
      timelessJewelTypes = {"Glorious Vanity"},
      timelessJewelSeedMin = {100}, timelessJewelSeedMax = {100},
      nodeIDList = {size=1, [6]={size=3}},
      load = require("Modules.DataJewelFileLoader"),
    }`;

  const lookUp = encodeHostFrame({ code: 'return data.load("GloriousVanity"):byte(1,4)' });

  const input = [
    `${Buffer.byteLength(script)}\n${script}`,
    `${json.length} runtime/lua/dkjson.lua\n`,
    json,
    `${Buffer.byteLength(wrapper)} src/HeadlessWrapper.lua\n${wrapper}`,
    '0 src/Modules/DataJewelFileLoader.lua\n',
    'tree src/TreeData/3_30/tree.lua\nend\n',
    encodeHostFrame({ code: 'return read("TreeData/3_30/tree.lua",1,1)' }),
    '\n',
    JSON.stringify(binary.size),
    '\ntree',
    lookUp,
    '\n',
    JSON.stringify(binary.size),
    '\n',
    Buffer.from([3, 0, 10, 255]),
    lookUp,
    '\n',
    JSON.stringify(binary.missing),
    '\n',
  ];

  const child = Bun.spawn([executable, String(process.pid)], {
    env: {},
    stdin: Buffer.concat(input.map((part) => Buffer.from(part))),
    stdout: 'pipe',
    stderr: 'inherit',
  });

  const output = await new Response(child.stdout).text();

  const status = await child.exited;

  assert.equal(status, 0);

  const replies: unknown[] = output
    .trim()
    .split('\n')
    .map((line): unknown => JSON.parse(line));

  assert.deepEqual(replies, [
    binary.tree,
    { version: 1, kind: 'result', output: '1 tree' },
    binary.jewel,
    { version: 1, kind: 'result', output: '3\t0\t10\t255' },
    binary.jewel,
    {
      version: 1,
      kind: 'error',
      error:
        'Cannot load verified Timeless Jewel data for GloriousVanity. Repair PoB, reset the session and reopen the build.',
    },
  ]);
}
