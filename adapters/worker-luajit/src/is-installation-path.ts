export function isInstallationPath(path: string, platform: NodeJS.Platform) {
  return platform === 'win32' ? /^[a-zA-Z]:[\\/]/u.test(path) : /^\/(?!\/)/u.test(path);
}
