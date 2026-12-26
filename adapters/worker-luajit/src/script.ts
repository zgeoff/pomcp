import engine from '../lua/engine.lua' with { type: 'text' };
import reflection from '../lua/reflection.lua' with { type: 'text' };
import session from '../lua/session.lua' with { type: 'text' };
import { protocol } from './protocol.ts';

export const script = [
  engine,
  reflection,
  `local schema = [==[${JSON.stringify(protocol)}]==]`,
  session,
].join('\n');
