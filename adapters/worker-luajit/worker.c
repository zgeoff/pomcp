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
#include <signal.h>
#include <sys/prctl.h>
#include <sys/resource.h>
#include <unistd.h>
#endif

extern int luaopen_utf8(lua_State *);
#define MEMORY_LIMIT (640UL * 1024 * 1024)

#ifdef _WIN32
static VOID CALLBACK parent_exited(PVOID context, BOOLEAN timed_out) {
    TerminateProcess(GetCurrentProcess(), 1);
}
#endif

static int restrict_process(unsigned long parent) {
#ifdef _WIN32
    HANDLE owner = OpenProcess(SYNCHRONIZE, FALSE, parent);
    HANDLE wait;
    if (!owner || !RegisterWaitForSingleObject(&wait, owner, parent_exited, NULL, INFINITE, WT_EXECUTEONLYONCE)) return 0;
    HANDLE job = CreateJobObjectW(NULL, NULL);
    JOBOBJECT_EXTENDED_LIMIT_INFORMATION limits = {0};
    limits.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_PROCESS_MEMORY;
    limits.ProcessMemoryLimit = MEMORY_LIMIT;
    return job && SetInformationJobObject(job, JobObjectExtendedLimitInformation, &limits, sizeof limits)
        && AssignProcessToJobObject(job, GetCurrentProcess())
        && _setmode(_fileno(stdin), _O_BINARY) != -1 && _setmode(_fileno(stdout), _O_BINARY) != -1;
#else
    struct rlimit limit = {MEMORY_LIMIT, MEMORY_LIMIT};
    return prctl(PR_SET_PDEATHSIG, SIGKILL) == 0 && (unsigned long)getppid() == parent
        && setrlimit(RLIMIT_AS, &limit) == 0;
#endif
}

int main(int argc, char **argv) {
    if (argc != 2 || !restrict_process(strtoul(argv[1], NULL, 10))) return 1;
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
