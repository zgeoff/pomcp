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

local function openXML(xml)
    agent.build = nil
    engine.loadBuildFromXML(xml, "pomcp")
    agent.build = engine.build
    active()
end

function pob.open(name)
    assert(type(name) == "string", "give a build name")
    openXML(request(wire.open, name))
end
function pob.reload() openXML(request(kinds.reload)) end
function pob.new()
    request(kinds.detach)
    engine.newBuild()
    agent.build = engine.build
    active()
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
    return active().calcsTab.mainOutput
end
local function export()
    return assert(active():SaveDB("pomcp"))
end
pob.recalculate, pob.export = recalculate, export
function pob.propose(name, notes)
    assert(type(name) == "string" and type(notes) == "string" and #notes <= 8192, "give a name and up to 8192 bytes of notes")
    local generation = request(kinds.capture)
    recalculate()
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
    local success, result = pcall(execute, command)
    if unsupported then
        send({kind=wire.error, error=unsupported})
    elseif success then
        send({kind=wire.result, output=result})
    else
        send({kind=wire.error, error=tostring(result):sub(1,wire.errorBytes)})
    end
end
