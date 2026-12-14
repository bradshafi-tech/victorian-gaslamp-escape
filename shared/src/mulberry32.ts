/** Seeded PRNG */
export function mulberry32(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fresh shareable room seed — crypto when available, else time^random mix. */
export function freshSeed(): number {
  try {
    const g = globalThis as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } };
    if (g.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      g.crypto.getRandomValues(buf);
      return (buf[0]! ^ (Date.now() >>> 0)) >>> 0;
    }
  } catch {
    /* fall through */
  }
  return ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0) >>> 0;
}

export function pickSeed(seed?: number) {
  return seed !== undefined ? seed >>> 0 : freshSeed();
}

export function formatSeed(seed: number): string {
  return (seed >>> 0).toString(16).toUpperCase().padStart(8, "0");
}
