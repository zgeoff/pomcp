export function isSafeName(name: string) {
  return (
    name.length > 0 &&
    name.length <= 120 &&
    name.trim() === name &&
    !name.endsWith('.') &&
    !/[<>:"/\\|?*]/u.test(name) &&
    !/[\p{Cc}\p{Cs}]/u.test(name) &&
    !/^(?:con|prn|aux|nul|conin\$|conout\$|(?:com|lpt)[0-9¹²³]) *(?:\.|$)/iu.test(name)
  );
}
