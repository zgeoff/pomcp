import type { Game } from '@pomcp/session';

export interface Installation {
  kind: 'selected';
  game: Game;
  path: string;
  reason: 'POMCP_POB_DIR' | 'Windows default';
}
