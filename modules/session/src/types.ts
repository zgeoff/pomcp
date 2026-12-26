export type Game = 'PoE1' | 'PoE2';

export interface Refusal {
  kind: 'refused';
  message: string;
}

export interface Build {
  kind: 'saved';
  name: string;
  xml: string;
}

export interface Builds {
  list: (signal?: AbortSignal) => Promise<string[] | Refusal>;
  open: (name: string, signal?: AbortSignal) => Promise<Build | Refusal>;
  read: (name: string) => Build | Refusal;
  decode: (text: string) => string | Refusal;
  propose: (source: Build, name: string, xml: string) => string | Refusal;
}

export type Request =
  | { kind: 'open'; name: string }
  | { kind: 'builds' | 'changed' | 'reload' | 'detach' | 'capture' }
  | { kind: 'load'; text: string }
  | { kind: 'propose'; generation: number; name: string; text: string };

export type Answer = { value: number | string | string[] | boolean } | { error: string };

export type Result =
  | { kind: 'result'; game: Game; output: string; pob: string }
  | Refusal
  | { kind: 'lost'; message: string };

export interface Worker {
  run: (
    code: string,
    build: string | undefined,
    respond: (message: Request, signal: AbortSignal) => Promise<Answer>,
  ) => Promise<Result>;
  stop: () => void;
}
