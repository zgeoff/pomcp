local files = {}
while true do
    local header = assert(io.read("*l"))
    if header == "end" then break end
    local size, path = header:match("^(%d+) (.+)$")
    files[path] = size == "0" and "" or assert(io.read(tonumber(size)))
end

local function compile(text, name, env)
    return load(text, name, "t", env)
end

local function copy(values)
    local result = {}
    for key, value in pairs(values) do result[key] = value end
    return result
end

-- Keep both the engine and user chunks outside the pipe driver's globals.
local function globals()
    local env = {
        assert=assert, error=error, ipairs=ipairs, pairs=pairs, next=next,
        pcall=pcall, xpcall=xpcall, select=select, tonumber=tonumber, tostring=tostring,
        type=type, unpack=unpack, rawget=rawget, rawset=rawset, rawequal=rawequal,
        getmetatable=getmetatable, setmetatable=setmetatable, _VERSION=_VERSION,
        string=copy(string), table=copy(table), bit=copy(bit), math=copy(math),
        coroutine=copy(coroutine),
    }
    env.string.dump = nil
    env._G = env
    return env
end
getmetatable("").__metatable = false
string.dump = nil
local engine, agent = globals(), globals()
local function noop() end
engine.os = { time=os.time, clock=os.clock, date=os.date, difftime=os.difftime, getenv=noop }
engine.print = noop
engine.arg = {}
engine.collectgarbage = noop
engine.jit = { version_num=jit.version_num, arch=jit.arch, os=jit.os, opt={start=noop}, off=noop }
local unsupported
engine.io = {
    open=function(path, mode)
        if mode ~= "r" and mode ~= "rb" then return nil, "read only" end
        -- PoB can continue without its compressed jewel tables and omit passive changes.
        if path:find("Data/TimelessJewelData/", 1, true) then
            unsupported = "Timeless Jewel lookups are unsupported. Reset the session and use desktop PoB for this build."
            error(unsupported)
        end
        local text = files["src/"..path] or (path == "../manifest.xml" and files["manifest.xml"])
        if not text then return nil, path..": No such file or directory" end
        return { read=function() return text end, close=noop }
    end,
    read=function() error(engine.launch.promptMsg or "initialization failed") end
}

local function loadSource(path)
    local text = files[path]
    if not text then return nil, "no source: "..path end
    return compile(text:gsub("^#[^\n]*", ""), "@"..path, engine)
end

function engine.loadfile(path) return loadSource("src/"..path) end
function engine.loadstring(text) return compile(text, "=data", engine) end
function engine.dofile(path) return assert(engine.loadfile(path))() end

local loaded = {bit=engine.bit, jit=engine.jit, ["lua-utf8"]=utf8}
function engine.require(name)
    if loaded[name] then return loaded[name] end
    local path = name:gsub("%.", "/")
    for _, location in ipairs({"src/"..path..".lua", "runtime/lua/"..path..".lua", "runtime/lua/"..path.."/init.lua"}) do
        if files[location] then
            local module = assert(loadSource(location))(name)
            loaded[name] = module or true
            return loaded[name]
        end
    end
    error("unavailable module: "..name)
end

engine.dofile("HeadlessWrapper.lua")
assert(engine.build, engine.launch.promptMsg)
agent.new, agent.data = engine.new, engine.data
