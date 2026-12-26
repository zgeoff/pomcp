import { expect, test } from 'bun:test';
import { escapeControls } from './escape-controls.ts';

test('it escapes terminal controls and keeps line breaks and tabs', () => {
  expect(escapeControls('text\u001B[0m\t\n\r\u009B')).toBe('text\\u001b[0m\t\n\\r\\u009b');
});

test('it preserves control characters when parsing machine output', () => {
  const text = 'a\u0085b';
  const serialized = escapeControls(JSON.stringify(text));
  const parsed: unknown = JSON.parse(serialized);

  expect(parsed).toBe(text);
});
