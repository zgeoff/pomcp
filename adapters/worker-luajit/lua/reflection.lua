local function read(path, first, last)
    local text = assert(files[path] or files["src/"..path], "unknown source path")
    first = math.max(1, math.floor(first or 1))
    last = math.min(last or first + 39, first + 79)
    local result, number, bytes = {}, 0, 0
    for line in text:gmatch("[^\n]*\n?") do
        number = number + 1
        if number > last or bytes >= 12000 then break end
        if number >= first then
            result[#result+1] = number.." "..line:sub(1, 400):gsub("\n$", "")
            bytes = bytes + #result[#result]
        end
    end
    return table.concat(result, "\n")
end

local function source(fn)
    assert(type(fn) == "function", "pass a function")
    local info = debug.getinfo(fn, "S")
    local path = info.source:sub(2)
    if not files[path] then return info.short_src end
    return path..":"..info.linedefined.."\n"..read(path, info.linedefined - 5, info.lastlinedefined)
end

local paths = {}
for path in pairs(files) do
    if path:match("%.lua$") then paths[#paths+1] = path end
end
table.sort(paths, function(left, right)
    local function priority(path)
        if path:match("^src/Modules/") or path:match("^src/Classes/") then return "1"..path end
        return "2"..path
    end
    return priority(left) < priority(right)
end)

local function search(pattern, tests)
    assert(type(pattern) == "string" and #pattern <= 120, "use a short Lua pattern")
    local hits = {}
    for _, path in ipairs(paths) do
        if not tests or path:match("^spec/") then
            local number = 0
            for line in files[path]:gmatch("([^\n]*)\n?") do
                number = number + 1
                if line:find(pattern, 1, tests) then
                    hits[#hits+1] = path..":"..number.." "..line:sub(1,240)
                    if #hits == 24 then return table.concat(hits, "\n") end
                end
            end
        end
    end
    return table.concat(hits, "\n")
end

local function inspect(value)
    if type(value) == "function" then return source(value) end
    if type(value) ~= "table" then return tostring(value):sub(1,1024) end
    local rows = {}
    local function fields(object)
        for key, field in next, object do
            if #rows >= 80 then break end
            local kind = type(field)
            local display = (kind == "table" or kind == "function") and kind or tostring(field)
            rows[#rows+1] = tostring(key):sub(1,80).." = "..display:sub(1,120)
        end
    end
    fields(value)
    local meta = getmetatable(value)
    if type(meta) == "table" and type(meta.__index) == "table" then fields(meta.__index) end
    table.sort(rows)
    return table.concat(rows, "\n")
end

agent.read, agent.source, agent.inspect = read, source, inspect
function agent.examples(symbol) return search(symbol, true) end
function agent.search(pattern) return search(pattern, false) end
function agent.help()
    return [[Start with return pob.builds(), then pob.open("name"). Globals persist. Return values or print.
Use build, data, new("Item"):Item(raw), pob.recalculate(), inspect(build.calcsTab), source(build.SaveDB).
Find real Lua with examples("GetMiscCalculator"), search("pattern"), read("src/Modules/Build.lua",1,40).
pob.changed() checks the saved original. pob.reload() discards experiments. pob.propose("variant","notes") creates a comparison XML.
pob.new() and pob.load(codeOrXML) detach from disk. pob.export() returns XML. pob.version() reports PoB.]]
end
