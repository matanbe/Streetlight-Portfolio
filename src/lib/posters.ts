// a video hero's poster at phone size: made at build time (800px webp, a few KB) and served by src/pages/p/[name].webp.ts.
// if the original can't be fetched, or sharp isn't there, the original address is used as is.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
const made = new Map<string, Promise<{ name: string; data: Buffer } | null>>();
const make = async (url: string) => { try {
  const src = url.startsWith('/') ? await readFile('public' + url) : await fetch(url, { signal: AbortSignal.timeout(20000) }).then(async r => { if (!r.ok) throw new Error(String(r.status)); return Buffer.from(await r.arrayBuffer()); });
  const data = await (await import('sharp')).default(src).resize({ width: 800, withoutEnlargement: true }).webp({ quality: 72 }).toBuffer();
  return { name: createHash('md5').update(data).digest('hex').slice(0, 12), data };
} catch (e) { console.warn('[poster] kept as is:', url, String(e)); return null; } };
export const smallPoster = async (url: string): Promise<{ url: string; name?: string; data?: Buffer }> => {
  if (!made.has(url)) made.set(url, make(url));
  const m = await made.get(url)!; return m ? { url: `/p/${m.name}.webp`, ...m } : { url };
};
