import { join } from 'node:path';
import type { Installation } from './types.ts';

export function resolveInstallation(
  override: string | undefined,
  appData: string | undefined,
): Installation {
  if (override !== undefined) {
    return { path: override, reason: 'POMCP_POB_DIR' };
  }

  return {
    path:
      appData !== undefined && appData !== ''
        ? join(appData, 'Path of Building Community (PoE2)')
        : undefined,
    reason: 'Windows default',
  };
}
