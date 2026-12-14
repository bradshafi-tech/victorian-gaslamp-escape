/**
 * Prop URL picker — Quaternius CC0 pack merged ahead of generated KayKit/Questbound lists.
 */
import {
  PROP_URLS_BY_PACK as BASE_PACKS,
  PROP_URLS_BY_ROLE as BASE_ROLES,
} from "./propCatalog.generated";
import { QUATERNIUS_BY_PACK, QUATERNIUS_BY_ROLE, QUATERNIUS_PACK } from "./quaterniusCatalog";

function mergeRoleLists(
  base: Record<string, string[]>,
  extra: Record<string, string[]>
): Record<string, string[]> {
  const out: Record<string, string[]> = { ...base };
  for (const [role, urls] of Object.entries(extra)) {
    const prev = out[role] ?? [];
    // Prefer new Quaternius meshes first so rooms show the freshly imported look.
    out[role] = [...urls, ...prev.filter((u) => !urls.includes(u))];
  }
  return out;
}

export const PROP_URLS_BY_ROLE = mergeRoleLists(BASE_ROLES, QUATERNIUS_BY_ROLE);

export const PROP_URLS_BY_PACK: Record<string, Record<string, string[]>> = {
  ...BASE_PACKS,
  ...QUATERNIUS_BY_PACK,
};

export function pickPropUrl(
  role: string,
  rand: () => number,
  packs?: string[]
): string | undefined {
  if (packs?.length) {
    const pool: string[] = [];
    // Always allow Quaternius when any indoor/dungeon pack is requested
    const effective = packs.includes(QUATERNIUS_PACK)
      ? packs
      : [QUATERNIUS_PACK, ...packs];
    for (const pack of effective) {
      const list = PROP_URLS_BY_PACK[pack]?.[role];
      if (list?.length) pool.push(...list);
    }
    if (pool.length) return pool[Math.floor(rand() * pool.length)];
  }
  const list = PROP_URLS_BY_ROLE[role];
  if (!list?.length) return undefined;
  return list[Math.floor(rand() * list.length)];
}
