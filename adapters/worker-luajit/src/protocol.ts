export const protocol = {
  version: 1,
  fields: { code: 'code', build: 'build', error: 'error', value: 'value' },
  nameBytes: 4096,
  textBytes: 2_097_152,
  errorBytes: 2048,
  result: 'result',
  error: 'error',
  simple: ['builds', 'changed', 'reload', 'detach', 'capture'],
  open: 'open',
  load: 'load',
  propose: 'propose',
} as const;
