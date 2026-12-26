export function escapeControls(text: string) {
  return text.replaceAll(/\p{Cc}/gu, (character) =>
    character === '\n' || character === '\t'
      ? character
      : JSON.stringify(character)
          .slice(1, -1)
          .replaceAll(/\p{Cc}/gu, '�'),
  );
}
