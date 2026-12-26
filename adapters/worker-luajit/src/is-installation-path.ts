export function isInstallationPath(path: string, platform: NodeJS.Platform) {
  return platform === 'win32' ? /^[a-z]:[\\/]/iu.test(path) : /^\/(?!\/)/u.test(path);
}
