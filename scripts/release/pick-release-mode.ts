export function pickReleaseMode(version: string, changed: boolean, tagged: boolean) {
  if (changed && version !== '0.1.0') {
    return 'ship';
  }

  return tagged ? 'update' : 'wait';
}
