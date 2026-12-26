-- Adapted from Path of Building Community (PoE2) v0.28.0
-- src/HeadlessWrapper.lua and src/_SimpleGraphic.def.lua
-- Copyright (c) 2016 David Gowor, MIT. See THIRD-PARTY.txt.

local function noop() end
local function empty() return "" end
local function zero() return 0 end
local function one() return 1 end
local callbacks = {}
local main

function SetCallback(name, fn) callbacks[name] = fn end
function GetCallback(name) return callbacks[name] end
function SetMainObject(object) main = object end
function runCallback(name, ...)
    if callbacks[name] then return callbacks[name](...) end
    if main and main[name] then return main[name](main, ...) end
end

local image = {}
function NewImageHandle() return setmetatable({}, { __index = image }) end
function image:Load() self.valid = true end
function image:Unload() self.valid = false end
function image:IsValid() return self.valid end
function image:IsLoading() return false end
function image:ImageSize() return 1, 1 end
image.SetLoadingPriority = noop

function GetScreenSize() return 1920, 1080 end
function GetCursorPos() return 0, 0 end
function StripEscapes(text)
    return (text:gsub("%^%d", ""):gsub("%^x%x%x%x%x%x%x", ""))
end
GetScreenScale, GetDPIScaleOverridePercent, DrawStringWidth = one, one, one
GetTime, GetAsyncCount, DrawStringCursorIndex = zero, zero, zero
GetScriptPath, GetRuntimePath, GetUserPath, GetWorkDir = empty, empty, empty, empty
Deflate, Inflate = empty, empty
for _, name in ipairs({
    "SetClearColor", "SetDrawLayer", "GetDrawLayer", "SetViewport", "SetBlendMode",
    "SetDrawColor", "GetDrawColor", "SetDPIScaleOverridePercent", "DrawImage",
    "DrawImageQuad", "DrawString", "RenderInit", "NewFileSearch", "GetCloudProvider",
    "SetWindowTitle", "SetCursorPos", "ShowCursor", "IsKeyDown", "Copy", "Paste",
    "MakeDir", "RemoveDir", "SetWorkDir", "LaunchSubScript", "AbortSubScript",
    "IsSubScriptRunning", "ConPrintf", "ConPrintTable", "ConExecute", "ConClear",
    "SpawnProcess", "OpenURL", "SetProfiling", "TakeScreenshot", "Restart", "Exit", "SetForeground",
}) do _G[name] = noop end

function PCall(fn, ...)
    local result = { pcall(fn, ...) }
    if not result[1] then return result[2] end
    return nil, unpack(result, 2)
end
local function module(name)
    return assert(loadfile(name:match("%.lua$") and name or name..".lua"))
end
function LoadModule(name, ...) return module(name)(...) end
function PLoadModule(name, ...) return PCall(module(name), ...) end

local loadModule = require
function require(name)
    if name ~= "lcurl.safe" then return loadModule(name) end
end

dofile("Launch.lua")
runCallback("OnInit")
runCallback("OnFrame")
assert(not main.promptMsg, main.promptMsg)
build = main.main.modes.BUILD

function newBuild()
    if GlobalCache and GlobalCache.cachedData then wipeGlobalCache() end
    main.main:SetMode("BUILD", false, "pomcp")
    runCallback("OnFrame")
end
function loadBuildFromXML(text, name)
    main.main:SetMode("BUILD", false, name, text)
    runCallback("OnFrame")
end
