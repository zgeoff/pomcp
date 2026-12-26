import type { Answer } from '@pomcp/session';
import { protocol } from './protocol.ts';

interface Command {
  code: string;
  build?: string | undefined;
}

export function encodeHostFrame(payload: Answer | Command) {
  const fields = protocol.fields;
  const version = protocol.version;

  if ('code' in payload) {
    return JSON.stringify({ version, [fields.code]: payload.code, [fields.build]: payload.build });
  }

  if ('error' in payload) {
    return JSON.stringify({ version, [fields.error]: payload.error });
  }

  return JSON.stringify({ version, [fields.value]: payload.value });
}
