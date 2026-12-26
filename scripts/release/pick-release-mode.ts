export function pickReleaseMode(version: string, previous: string, tagged: boolean) {
  if (version !== previous && version !== '0.1.0') {
    return 'ship';
  }

  return tagged ? 'update' : 'wait';
}
