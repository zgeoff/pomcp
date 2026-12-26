#include <stdio.h>
#include <stdlib.h>
#include <lua.h>
#include <lauxlib.h>
#include <lualib.h>
#ifdef _WIN32
#include <windows.h>
#include <fcntl.h>
#include <io.h>
#else
#include <sys/resource.h>
#endif

extern int luaopen_utf8(lua_State *);
#define MEMORY_LIMIT (640UL * 1024 * 1024)

static int restrict_process(void) {
#ifdef _WIN32
    HANDLE job = CreateJobObjectW(NULL, NULL);
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits = {0};
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_PROCESS_MEMORY;
    limits.ProcessMemoryLimit = MEMORY_LIMIT;
    return job && SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof limits)
        && AssignProcessToJobObject(job, GetCurrentProcess())
        && _setmode(_fileno(stdin), _O_BINARY) != -1 && _setmode(_fileno(stdout), _O_BINARY) != -1;
#else
    struct rlimit limit = {MEMORY_LIMIT, MEMORY_LIMIT};
    return setrlimit(RLIMIT_AS, &limit) == 0;
#endif
}

int main(void) {
    if (!restrict_process()) return 1;
    lua_State *state = luaL_newstate();
    if (!state) return 1;
    luaL_openlibs(state);
    lua_pushcfunction(state, luaopen_utf8);
    lua_call(state, 0, 1);
    lua_setglobal(state, "utf8");
    const char *bootstrap =
        "local size = tonumber(io.read('*l')); "
        "assert(load(io.read(size), '@worker.lua', 't'))()";
    if (luaL_dostring(state, bootstrap)) {
        fprintf(stderr, "%.1024s\n", lua_tostring(state, -1));
        return 1;
    }
    lua_close(state);
    return 0;
}
