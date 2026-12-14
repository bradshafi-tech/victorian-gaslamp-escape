import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CACHE_DIR = path.resolve(__dirname, "../../client/public/assets/web-cache");

export type PolyResult = {
  id: string;
  name: string;
  download: string;
  licence: string;
  attribution?: string;
  triangles?: number;
};

export async function searchPolyPizza(q: string): Promise<PolyResult[]> {
  const key = process.env.POLY_PIZZA_KEY;
  if (!key) {
    return curatedFallback(q);
  }
  const url = `https://api.poly.pizza/v1.1/search/${encodeURIComponent(q)}?limit=12`;
  const res = await fetch(url, { headers: { "X-Auth-Token": key } });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Poly Pizza ${res.status}: ${text.slice(0, 200)}`);
  }
  const data = (await res.json()) as {
    results?: Array<{
      ID?: string;
      id?: string;
      Title?: string;
      name?: string;
      Download?: string;
      download?: string;
      Licence?: string;
      license?: string;
      Attribution?: string;
      TriangleCount?: number;
    }>;
  };
  const list = data.results || [];
  return list
    .map((r) => ({
      id: String(r.ID || r.id || ""),
      name: String(r.Title || r.name || "model"),
      download: String(r.Download || r.download || ""),
      licence: String(r.Licence || r.license || "unknown"),
      attribution: r.Attribution,
      triangles: r.TriangleCount,
    }))
    .filter((r) => r.id && r.download)
    .filter((r) => /cc0|public domain/i.test(r.licence) || r.licence === "1");
}

function curatedFallback(q: string): PolyResult[] {
  const all: PolyResult[] = [
    {
      id: "kenney-chair",
      name: "Kenney Chair (curated)",
      download: "https://raw.githubusercontent.com/KenneyNL/Furniture-Kit/master/Models/GLTF%20format/chair.glb",
      licence: "CC0",
    },
    {
      id: "kenney-table",
      name: "Kenney Table (curated)",
      download: "https://raw.githubusercontent.com/KenneyNL/Furniture-Kit/master/Models/GLTF%20format/table.glb",
      licence: "CC0",
    },
    {
      id: "kenney-bookcase",
      name: "Kenney Bookcase (curated)",
      download: "https://raw.githubusercontent.com/KenneyNL/Furniture-Kit/master/Models/GLTF%20format/bookcase.glb",
      licence: "CC0",
    },
  ];
  const qq = q.toLowerCase();
  return all.filter((a) => a.name.toLowerCase().includes(qq) || qq.length < 2);
}

export async function downloadAndCache(id: string, downloadUrl: string, name: string) {
  await fs.mkdir(CACHE_DIR, { recursive: true });
  const safe = id.replace(/[^a-zA-Z0-9_-]/g, "_");
  const file = path.join(CACHE_DIR, `${safe}.glb`);
  const res = await fetch(downloadUrl);
  if (!res.ok) throw new Error(`Download failed ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(file, buf);
  return {
    id,
    name,
    path: `/assets/web-cache/${safe}.glb`,
  };
}
