local json = assert(loadSource("runtime/lua/dkjson.lua"))()
local wire = assert(json.decode(schema))
local fields = wire.fields
local kinds = {}
for _, kind in ipairs(wire.simple) do kinds[kind] = kind end
local function decode(line)
    local message = assert(json.decode(line))
    assert(message.version == wire.version, "incompatible worker protocol")
    return message
end
local function send(message)
    message.version = wire.version
    io.write(json.encode(message), "\n")
    io.flush()
end

local function request(kind, name, text, generation)
    assert(not unsupported, unsupported)
    assert(not name or #name <= wire.nameBytes, "name too long")
    assert(not text or #text <= wire.textBytes, "XML or share code exceeds 2 MiB")
    send({kind=kind, name=name, text=text, generation=generation})
    local reply = decode(assert(io.read("*l")))
    if reply[fields.error] then error(reply[fields.error], 2) end
    return reply[fields.value]
end

local function readBinary(kind, name)
    local size = request(kind, name)
    assert(size > 0)
    if size <= 64 * 1024 * 1024 then
        local bytes = assert(io.read(size))
        assert(#bytes == size)
        return bytes
    end

    -- A single read of an Abyss table grows LuaJIT's scratch space to 128 MiB.
    -- Windows needs another 64 MiB to shrink it while PoB holds the table.
    local buffer = require("string.buffer").new(size)
    while #buffer < size do
        local count = math.min(size - #buffer, 1024 * 1024)
        local chunk = assert(io.read(count))
        assert(#chunk == count)
        buffer:put(chunk)
    end
    collectgarbage()
    local bytes = buffer:get()
    buffer:free()
    return bytes
end

-- LuaJIT can otherwise wait until the heap doubles, past the worker limit.
local function collectUnderPressure()
    if collectgarbage("count") > 480 * 1024 then collectgarbage() end
end

-- Reuse tree reads within one call, leaving room for a simultaneous Abyss lookup.
local treeCache, cachedBytes = {}, 0
setmetatable(files, { __index = function(_, path)
    if trees[path] then
        if treeCache[path] then return treeCache[path] end
        -- A full source search creates temporary lines across every tree version.
        collectUnderPressure()
        local text = readBinary(wire.tree, path)
        if cachedBytes + #text <= 32 * 1024 * 1024 then
            treeCache[path] = text
            cachedBytes = cachedBytes + #text
        end
        return text
    end
end })

local loadedJewel

local function readJewel(name)
    local data = engine.data
    local jewelType
    for index, title in ipairs(data.timelessJewelTypes) do
        if title:gsub("%s+", "") == name then jewelType = index end
    end
    assert(jewelType and files["src/Modules/DataJewelFileLoader.lua"])
    -- Keep either the Legion tables or one large Abyss table. PoB reloads evicted
    -- tables through this same verified loader when the player switches trees.
    local first = jewelType >= 7 and 1 or 7
    for index = first, #data.timelessJewelTypes do data.timelessJewelLUTs[index] = nil end
    collectgarbage()
    loadedJewel = true
    local bytes = readBinary(wire.jewel, name)
    local size = #bytes
    local seeds = data.timelessJewelSeedMax[jewelType] - data.timelessJewelSeedMin[jewelType] + 1
    local nodes = data.nodeIDList
    if jewelType == 1 then
        local expected = nodes.size * seeds
        for id, node in pairs(nodes) do
            if type(id) == "number" then expected = expected + node.size end
        end
        assert(size == expected)
    elseif jewelType < 7 then
        assert(size == nodes.sizeNotable * seeds)
    else
        assert(bytes:sub(1, 4) == (jewelType == 11 and "ABYN" or "ABYS"))
        assert(bytes:byte(5) == 1 and bytes:byte(6) == jewelType)
    end
    return bytes
end

-- Replace only file access. PoB's helpers decode the original bytes and apply seed rules.
loaded["Modules.DataJewelFileLoader"] = function(name)
    assert(not unsupported, unsupported)
    local success, bytes = pcall(readJewel, name)
    if success then return bytes end
    unsupported = "Cannot load verified Timeless Jewel data for "..tostring(name):sub(1,80)..". Repair PoB, reset the session and reopen the build."
    error(unsupported)
end

local function checkedLookup(lookup)
    return function(...)
        assert(not unsupported, unsupported)
        local success, result = pcall(lookup, ...)
        if success then return result end
        unsupported = unsupported or "Unsupported Timeless Jewel data. Check the seed, repair PoB and reset the session."
        error(unsupported)
    end
end

local function startEngine()
    engine.dofile("HeadlessWrapper.lua")
    assert(engine.build, engine.launch.promptMsg)
    agent.new, agent.data = engine.new, engine.data
    if engine.data.timelessJewelTypes then
        -- Parsing several historical trees in a row can leave too little
        -- contiguous space for a later Abyss table, even after collection.
        local main = engine.launch.main
        if main and main.LoadTree then
            local loadTree = main.LoadTree
            function main:LoadTree(version, ...)
                if not self.tree[version] then collectgarbage() end
                return loadTree(self, version, ...)
            end
        end
        if engine.data.readLUT then engine.data.readLUT = checkedLookup(engine.data.readLUT) end
        if engine.data.readAbyssJewelLUT then
            engine.data.readAbyssJewelLUT = checkedLookup(engine.data.readAbyssJewelLUT)
        end
        -- PassiveSpec reports a missing lookup and continues with the original passive.
        engine.ConPrintf = function(message)
            if type(message) == "string" and message:match("^Missing LUT:") then
                unsupported = "Missing Timeless Jewel lookup. Check the seed and tree version, then reset the session."
                error(unsupported)
            end
        end
    end
end

local pob = {}
agent.pob = pob
function pob.builds() return request(kinds.builds) end
function pob.changed() return request(kinds.changed) end
function pob.version() return engine.launch.versionNumber end

local function active()
    assert(not engine.launch.promptMsg, engine.launch.promptMsg)
    local build = assert(agent.build, "open a build or call pob.new() first")
    assert(engine.launch.main.mode == "BUILD" and build == engine.build and build.targetVersion and build.calcsTab, "open a compatible build for this game")
    return build
end

local function finishBuild()
    agent.build = engine.build
    active()
    if engine.data.timelessJewelTypes then
        -- PoE 1 caches every parsed version. The build keeps the latest tree
        -- and each spec keeps its own tree, so unused versions can expire.
        local trees = engine.launch.main.tree
        if not getmetatable(trees) then setmetatable(trees, { __mode = "v" }) end
        -- Only now has PoB replaced the previous build's tabs and passive specs.
        collectgarbage()
    end
end

local function openXML(xml)
    agent.build = nil
    engine.loadBuildFromXML(xml, "pomcp")
    finishBuild()
end

function pob.open(name)
    assert(type(name) == "string", "give a build name")
    openXML(request(wire.open, name))
end
function pob.reload() openXML(request(kinds.reload)) end
function pob.new()
    request(kinds.detach)
    engine.newBuild()
    finishBuild()
end
function pob.load(text)
    assert(type(text) == "string", "give XML or a share code")
    openXML(request(wire.load, nil, text))
end
local function recalculate()
    local build = active()
    build.configTab:BuildModList()
    build.buildFlag = true
    engine.runCallback("OnFrame")
    if engine.data.timelessJewelTypes then collectUnderPressure() end
    return active().calcsTab.mainOutput
end
local function export()
    return assert(active():SaveDB("pomcp"))
end
pob.recalculate, pob.export = recalculate, export
local function checkInactiveJewels(build)
    if not engine.data.timelessJewelTypes then return end
    for _, spec in ipairs(build.treeTab.specList) do
        if spec ~= build.spec then
            for socket, id in pairs(spec.jewels) do
                local item = build.itemsTab.items[id]
                if spec.allocNodes[socket] and item and item.jewelData and item.jewelData.conqueredBy then
                    spec:BuildAllDependsAndPaths()
                    break
                end
            end
        end
    end
end

function pob.propose(name, notes)
    assert(type(name) == "string" and type(notes) == "string" and #notes <= 8192, "give a name and up to 8192 bytes of notes")
    local generation = request(kinds.capture)
    recalculate()
    checkInactiveJewels(active())
    local edit = active().notesTab.controls.edit
    local original = edit.buf
    edit.buf = original.."\n"..notes
    local success, xml = pcall(export)
    edit.buf = original
    if not success then error(xml) end
    return request(wire.propose, name, xml, generation)
end

local lines, size
local function emit(...)
    local parts = {}
    for index=1, select("#", ...) do
        local value = select(index, ...)
        local text = type(value) == "table" and json.encode(value) or tostring(value)
        size = size + #text + 1
        assert(size <= wire.textBytes, "output exceeds 2 MiB, select fewer fields or use inspect")
        parts[index] = text
    end
    if #parts > 0 then lines[#lines+1] = table.concat(parts, "\t") end
end
agent.print = emit

local function execute(command)
    assert(not unsupported, unsupported)
    lines, size = {}, 0
    if command[fields.build] then pob.open(command[fields.build]) end
    local chunk = assert(compile(command[fields.code], "=experiment", agent))
    emit(chunk())
    return table.concat(lines, "\n")
end

for line in io.lines() do
    local command = decode(line)
    -- Startup can request tree bytes, so consume the first command before reading replies.
    if not engine.build then startEngine() end
    local success, result = pcall(execute, command)
    treeCache, cachedBytes = {}, 0
    if loadedJewel then
        -- Glorious Vanity splits the original table into node strings during lookup.
        collectgarbage()
        loadedJewel = false
    end
    if unsupported then
        send({kind=wire.error, error=unsupported})
    elseif success then
        send({kind=wire.result, output=result})
    else
        send({kind=wire.error, error=tostring(result):sub(1,wire.errorBytes)})
    end
end
