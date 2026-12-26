import { inflateSync } from 'node:zlib';
import { z } from 'zod';
import { readSource } from './read-source.ts';

// PoB 2.69.1 uses up to six parts, 29 MiB compressed and 98 MiB inflated.
const compressedLimitBytes = 32 * 1024 * 1024;
const inflatedLimitBytes = 104 * 1024 * 1024;

const inflated = z.object({
  buffer: z.instanceof(Buffer),
  engine: z.object({ bytesWritten: z.number() }),
});

export function readJewel(folder: string, files: ReadonlyMap<string, string | null>, name: string) {
  const archive = `Data/TimelessJewelData/${name}.zip`;

  const paths = [...files.keys()].filter(
    (path) => path === archive || path.startsWith(`${archive}.part`),
  );

  if (paths.length === 0 || paths.length > 8) {
    return null;
  }

  const chunks: Buffer[] = [];
  let remaining = compressedLimitBytes;

  try {
    for (const [index, path] of paths.toSorted().entries()) {
      if (!(paths.length === 1 && path === archive) && path !== `${archive}.part${index}`) {
        return null;
      }

      const hash = files.get(path);

      if (hash === null || hash === undefined) {
        return null;
      }

      const bytes = readSource(folder, path, remaining);

      if (bytes === null || bytes.length === 0 || Bun.SHA1.hash(bytes, 'hex') !== hash) {
        return null;
      }

      chunks.push(bytes);

      remaining -= bytes.length;
    }

    const compressed = Buffer.concat(chunks);

    const result = inflated.parse(
      inflateSync(compressed, { info: true, maxOutputLength: inflatedLimitBytes }),
    );

    return result.engine.bytesWritten === compressed.length && result.buffer.length > 0
      ? result.buffer
      : null;
  } catch {
    return null;
  }
}
