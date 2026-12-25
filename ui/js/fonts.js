// Fonts handed to the composition player. The player runs in a sandboxed frame that
// cannot fetch anything itself, so the Studio page loads the files and passes the bytes in.

const FILES = [
  { family: 'Anton', file: 'anton-latin-400-normal.woff2', descriptors: { weight: '400' } },
  { family: 'Archivo', file: 'archivo-latin-wdth-normal.woff2', descriptors: { weight: '100 900', stretch: '62% 125%' } },
  { family: 'Fraunces', file: 'fraunces-latin-wght-normal.woff2', descriptors: { weight: '100 900' } },
  { family: 'Fraunces', file: 'fraunces-latin-wght-italic.woff2', descriptors: { weight: '100 900', style: 'italic' } },
  { family: 'Fredoka', file: 'fredoka-latin-wght-normal.woff2', descriptors: { weight: '300 700' } },
  { family: 'JetBrains Mono', file: 'jetbrains-mono-latin-wght-normal.woff2', descriptors: { weight: '100 800' } },
  { family: 'Caveat', file: 'caveat-latin-wght-normal.woff2', descriptors: { weight: '400 700' } },
  { family: 'Noto Sans Devanagari', file: 'noto-sans-devanagari-devanagari-wght-normal.woff2', descriptors: { weight: '100 900' } },
];

let cache = null;

/** Font bytes for the player, loaded once per app run. */
export function playerFonts() {
  if (!cache) {
    cache = Promise.all(FILES.map(async (f) => {
      try {
        const res = await fetch(new URL(`../fonts/${f.file}`, import.meta.url));
        if (!res.ok) return null;
        return { family: f.family, descriptors: f.descriptors, data: await res.arrayBuffer() };
      } catch (_) {
        return null;
      }
    })).then((list) => list.filter(Boolean));
  }
  // Each player gets its own copy of the bytes.
  return cache.then((list) => list.map((f) => ({ ...f, data: f.data.slice(0) })));
}
