/**
 * Import Gaslamp house-editor (KayKit) + Questbound props for Victorian Escape.
 * Registers allowlisted variants across indoor + outdoor packs and copies textures.
 *
 *   npm run import-assets
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "client/public/assets/local");
const REGISTRY_OUT = path.join(ROOT, "client/src/config/importedAssets.generated.ts");
const CATALOG_OUT = path.join(ROOT, "shared/src/propCatalog.generated.ts");
const HOME = process.env.USERPROFILE || process.env.HOME || "";
const MMORPG_MODELS = path.join(HOME, "Desktop/mmorpg/client/public/models");
const FURNITURE_CATALOG_TS = path.join(
  HOME,
  "Desktop/mmorpg/client/src/content/furniture-catalog.generated.ts"
);
const QUESTBOUND_PROPS = path.join(
  HOME,
  "Desktop/questbound/questbound/public/assets/fantasy-props/models"
);

/** Indoor + outdoor packs from Gaslamp housing editor */
const ALLOW_GROUPS = new Set([
  "Furniture",
  "Dungeon",
  "Dungeon Remastered",
  "Holiday",
  "Halloween",
  "Blocks",
  "Forest",
  "City",
  "Restaurant",
]);

/** Modern / structural noise — env props (trees, graves, fences) are allowed */
const DENY_NAME =
  /tomato|burger|fridge|oven|microwave|tv_|monitor|laptop|keyboard|mouse_|car_|truck|taxi|police|sedan|hatchback|stationwagon|spaceship|alien|zombie|wall_|stairs|roof_|trafficlight|dumpster|firehydrant|building_|road_|floor_foundation|floor_tile|floor_wood|floor_dirt|spikes|crate_large_multiple|singlesided|prototype|primitive_(cube|beam|slope|floor|pillar|doorway)|cube_prototype|food_|ingredient_|backsplash|sink|kitchencabinet|kitchencounter|crate_buns|crate_carrots|crate_cheese|crate_ham|crate_lettuce|crate_onions|crate_potatoes|crate_steak|crate_tomatoes/i;

const QUESTBOUND_NATURE = path.join(
  HOME,
  "Desktop/questbound/questbound/public/assets/stylized-nature/models"
);

type Role =
  | "desk"
  | "chair"
  | "bookshelf"
  | "cabinet"
  | "lamp"
  | "streetlamp"
  | "rug"
  | "portrait"
  | "chest"
  | "door"
  | "fireplace"
  | "alembic"
  | "parcel"
  | "world_pickup"
  | "scrolls"
  | "pedestal"
  | "tree"
  | "bush"
  | "grass"
  | "rock"
  | "fence"
  | "grave"
  | "path"
  | "crypt"
  | "pumpkin"
  | "column"
  | "settee";

type Entry = {
  id: string;
  role: Role;
  url: string;
  label: string;
  group: string;
  pack: string;
  licence: string;
};

function packKey(group: string): string {
  if (group === "Dungeon Remastered") return "dungeon_remastered";
  return group.toLowerCase().replace(/\s+/g, "_");
}

function classify(fileName: string, group: string): Role | null {
  const n = fileName.toLowerCase();
  if (DENY_NAME.test(n)) return null;

  // Portrait / frames
  if (/pictureframe|painting|portrait|plaque(?!_candles)/.test(n)) return "portrait";

  // Outdoor / halloween environment first
  if (/tree_|tree\.|commontree|deadtree|twistedtree|pine_|christmas_tree/.test(n)) return "tree";
  if (/bush/.test(n)) return "bush";
  if (/grass_/.test(n)) return "grass";
  if (/rockpath/.test(n)) return "path";
  if (/rock_/.test(n)) return "rock";
  if (/fence|arch_gate|arch\./.test(n)) return "fence";
  if (/grave|gravestone|gravemarker|coffin|skull|bone_|ribcage|shrine/.test(n)) return "grave";
  if (/path_/.test(n)) return "path";
  if (/crypt/.test(n)) return "crypt";
  if (/pumpkin/.test(n)) return "pumpkin";
  if (/column|pillar|post(?!_lantern)/.test(n) && !/barrier/.test(n)) return "column";

  // Beds / sofas — 2-tile indoor furniture (never outdoor ambient)
  if (/sofa|couch|divan|settee|bed(?!_frame_only)/.test(n) || /bed_decorated|bed_floor|bed_frame/.test(n))
    return "settee";

  if (/armchair|chair|stool|bench(?!_press)|footstool/.test(n)) return "chair";
  if (/table|desk|kitchentable|counter(?!_top|sink)/.test(n)) return "desk";
  if (/shelf|bookcase|bookshelf|books/.test(n)) return "bookshelf";
  if (/cabinet|cupboard|wardrobe|dresser|drawer/.test(n)) return "cabinet";
  // Tall outdoor posts only — candles / table lanterns stay "lamp"
  if (/streetlight|lightpost|post_lantern|lamp_post/.test(n)) return "streetlamp";
  if (/lamp|lantern|candle|candelabra|sconce|torch|post_skull/.test(n)) return "lamp";
  if (/rug|carpet|mat(?!erial)/.test(n)) return "rug";
  if (/trunk|chest(?!_plate)|crate|box_(?!a_open)|present_|cage/.test(n)) return "chest";
  if (/door|gate/.test(n) && !/trapdoor/.test(n)) return "door";
  if (/fireplace|hearth|chimney/.test(n)) return "fireplace";
  if (/bottle|potion|flask|alembic|vial|jar|keg|cauldron|chalice/.test(n)) return "alembic";
  if (/barrel|crate_wooden|parcel|pallet/.test(n)) return "parcel";
  if (/key_|key\.|keyring|coin/.test(n)) return "world_pickup";
  if (/scroll|book_/.test(n)) return "scrolls";
  if (/pedestal|plinth|stand_|weaponstand|dummy/.test(n)) return "pedestal";
  if (/banner|shield|sword_shield/.test(n)) return "portrait";

  // City leftovers worth keeping
  if (group === "City" && /bench|box|bush|streetlight|trash/.test(n)) {
    if (/bench/.test(n)) return "chair";
    if (/box|trash/.test(n)) return "parcel";
    if (/bush/.test(n)) return "bush";
    if (/streetlight/.test(n)) return "streetlamp";
  }

  // Restaurant: only chairs / tables / plain crates (no food props)
  if (group === "Restaurant") {
    if (/chair|stool/.test(n)) return "chair";
    if (/kitchentable|table_/.test(n)) return "desk";
    if (/^crate\.gltf$/i.test(n) || /^crate_lid/.test(n)) return "parcel";
  }

  return null;
}

function copyWithSidecars(src: string, destName: string): string | null {
  if (!fs.existsSync(src)) return null;
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const dest = path.join(OUT_DIR, destName);
  fs.copyFileSync(src, dest);

  const dir = path.dirname(src);
  const ext = path.extname(src).toLowerCase();
  if (ext === ".gltf") {
    const bin = path.join(dir, path.basename(src, path.extname(src)) + ".bin");
    const binAlt = src.replace(/\.gltf$/i, ".bin");
    for (const b of [bin, binAlt]) {
      if (fs.existsSync(b)) {
        fs.copyFileSync(b, path.join(OUT_DIR, path.basename(b)));
      }
    }
    for (const f of fs.readdirSync(dir)) {
      if (/\.(png|jpg|jpeg|webp)$/i.test(f)) {
        const tSrc = path.join(dir, f);
        const tDest = path.join(OUT_DIR, f);
        if (!fs.existsSync(tDest)) fs.copyFileSync(tSrc, tDest);
      }
    }
  }
  // Some remastered assets are `.gltf.glb` — also copy sibling textures from folder
  if (ext === ".glb" || /\.gltf\.glb$/i.test(src)) {
    for (const f of fs.readdirSync(dir)) {
      if (/\.(png|jpg|jpeg|webp)$/i.test(f)) {
        const tSrc = path.join(dir, f);
        const tDest = path.join(OUT_DIR, f);
        if (!fs.existsSync(tDest)) fs.copyFileSync(tSrc, tDest);
      }
    }
  }
  return `/assets/local/${destName}`;
}

function parseFurnitureCatalog(): { id: string; label: string; group: string; url: string }[] {
  if (!fs.existsSync(FURNITURE_CATALOG_TS)) {
    console.warn("missing furniture catalog", FURNITURE_CATALOG_TS);
    return [];
  }
  const text = fs.readFileSync(FURNITURE_CATALOG_TS, "utf8");
  const items: { id: string; label: string; group: string; url: string }[] = [];
  const re =
    /\{\s*"id":\s*"([^"]+)",\s*"label":\s*"([^"]+)",\s*"group":\s*"([^"]+)",\s*"url":\s*"([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    items.push({ id: m[1]!, label: m[2]!, group: m[3]!, url: m[4]! });
  }
  return items;
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const entries: Entry[] = [];
  const seen = new Set<string>();

  const catalog = parseFurnitureCatalog();
  console.log(`furniture catalog entries: ${catalog.length}`);
  const keptByGroup: Record<string, number> = {};
  for (const item of catalog) {
    if (!ALLOW_GROUPS.has(item.group)) continue;
    const base = path.basename(item.url);
    const role = classify(base, item.group);
    if (!role) continue;
    const disk = path.join(MMORPG_MODELS, item.url.replace(/^\/models\//, "").replace(/\//g, path.sep));
    const safe = `${role}_${item.id.replace(/[^a-zA-Z0-9._-]/g, "_")}${path.extname(base)}`;
    if (seen.has(safe)) continue;
    const url = copyWithSidecars(disk, safe);
    if (!url) {
      console.warn("missing model", disk);
      continue;
    }
    seen.add(safe);
    const pack = packKey(item.group);
    entries.push({
      id: `gaslamp_${item.id}`,
      role,
      url,
      label: item.label,
      group: item.group,
      pack,
      licence: "kaykit_cc0_via_gaslamp_housing",
    });
    keptByGroup[item.group] = (keptByGroup[item.group] ?? 0) + 1;
  }
  console.log("imported by group:", keptByGroup);

  const qbDirs: { dir: string; pack: string; group: string }[] = [
    { dir: QUESTBOUND_PROPS, pack: "questbound", group: "Questbound" },
    { dir: QUESTBOUND_NATURE, pack: "questbound_nature", group: "QuestboundNature" },
  ];
  for (const { dir, pack, group } of qbDirs) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (!/\.gltf$/i.test(f)) continue;
      const role = classify(f, group);
      if (!role) continue;
      const src = path.join(dir, f);
      const safe = `${role}_qb_${f.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      if (seen.has(safe)) continue;
      const url = copyWithSidecars(src, safe);
      if (!url) continue;
      seen.add(safe);
      entries.push({
        id: `qb_${path.basename(f, path.extname(f))}`,
        role,
        url,
        label: f,
        group,
        pack,
        licence: "quaternius_cc0",
      });
    }
  }
  console.log(`questbound packs added (total now ${entries.length})`);

  const registryBody = `/* Auto-generated by scripts/importAssets.ts — do not edit */
import { registerAsset, setPreferImportedMeshes, type AssetEntry } from "./assetRegistry";

export const importedAssets: AssetEntry[] = ${JSON.stringify(
    entries.map((e) => ({
      id: e.id,
      role: e.role,
      source: "local" as const,
      url: e.url,
      label: e.label,
      licence: e.licence,
      pack: e.pack,
    })),
    null,
    2
  )};

for (const a of importedAssets) {
  registerAsset(a);
}
setPreferImportedMeshes(${entries.length > 0 ? "true" : "false"});
`;
  fs.writeFileSync(REGISTRY_OUT, registryBody, "utf8");

  const byRole: Record<string, string[]> = {};
  const byPackRole: Record<string, Record<string, string[]>> = {};
  for (const e of entries) {
    (byRole[e.role] ??= []).push(e.url);
    const packMap = (byPackRole[e.pack] ??= {});
    (packMap[e.role] ??= []).push(e.url);
  }

  const catalogBody = `/* Auto-generated by scripts/importAssets.ts — do not edit */
export const PROP_URLS_BY_ROLE: Record<string, string[]> = ${JSON.stringify(byRole, null, 2)};

/** Pack → role → urls (Gaslamp housing groups + questbound) */
export const PROP_URLS_BY_PACK: Record<string, Record<string, string[]>> = ${JSON.stringify(
    byPackRole,
    null,
    2
  )};

export function pickPropUrl(
  role: string,
  rand: () => number,
  packs?: string[]
): string | undefined {
  if (packs?.length) {
    const pool: string[] = [];
    for (const pack of packs) {
      const list = PROP_URLS_BY_PACK[pack]?.[role];
      if (list?.length) pool.push(...list);
    }
    if (pool.length) return pool[Math.floor(rand() * pool.length)];
  }
  const list = PROP_URLS_BY_ROLE[role];
  if (!list?.length) return undefined;
  return list[Math.floor(rand() * list.length)];
}
`;
  fs.writeFileSync(CATALOG_OUT, catalogBody, "utf8");

  console.log(`Wrote ${entries.length} assets → ${REGISTRY_OUT}`);
  console.log(
    "by role:",
    Object.fromEntries(Object.entries(byRole).map(([k, v]) => [k, v.length]))
  );
}

main();
