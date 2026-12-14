import { useEffect, useState } from "react";
import {
  assetRegistry,
  preferImportedMeshes,
  registerAsset,
  setPreferImportedMeshes,
  type AssetEntry,
} from "../config/assetRegistry";
import { useGame } from "../state/gameStore";

type SearchHit = {
  id: string;
  name: string;
  download: string;
  licence: string;
};

export function AssetBrowser() {
  const setAssetDrawer = useGame((s) => s.setAssetDrawer);
  const [q, setQ] = useState("desk");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [local, setLocal] = useState<AssetEntry[]>([...assetRegistry]);
  const [status, setStatus] = useState("");
  const [tab, setTab] = useState<"local" | "web">("local");
  const [preferLocal, setPreferLocal] = useState(preferImportedMeshes);

  useEffect(() => {
    setLocal([...assetRegistry]);
  }, []);

  async function search() {
    setStatus("Searching…");
    try {
      const res = await fetch(`/api/assets/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "search failed");
      setHits(data.results || []);
      setStatus(`${(data.results || []).length} results`);
      setTab("web");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Search failed (is the server running?)");
      setHits([]);
    }
  }

  async function fetchAsset(hit: SearchHit) {
    setStatus(`Fetching ${hit.name}…`);
    try {
      const res = await fetch("/api/assets/fetch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: hit.id, download: hit.download, name: hit.name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "fetch failed");
      const role = guessRole(hit.name);
      registerAsset({
        id: `web_${hit.id}`,
        role,
        source: "web",
        url: data.path,
        label: hit.name,
        licence: hit.licence,
      });
      setLocal([...assetRegistry]);
      setStatus(`Cached ${hit.name} → ${data.path}`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "Fetch failed");
    }
  }

  return (
    <div className="drawer panel">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2>Asset Browser</h2>
        <button type="button" className="bar-btn" onClick={() => setAssetDrawer(false)}>
          Close
        </button>
      </div>
      <p style={{ color: "#b9a88a", fontSize: "0.8rem" }}>
        Tier 1: run <code>npm run import-assets</code> (scans questbound + mmorpg models). Optional
        extra folder: <code>npm run import-assets -- "D:\my\props"</code>. Tier 2: web CC0 search.
        Failures fall back to rich procedural Victorian meshes.
      </p>
      <label style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10, fontSize: "0.8rem" }}>
        <input
          type="checkbox"
          checked={preferLocal}
          onChange={(e) => {
            setPreferLocal(e.target.checked);
            setPreferImportedMeshes(e.target.checked);
            setStatus(e.target.checked ? "Using local/web GLBs when registered." : "Using procedural Victorian meshes.");
          }}
        />
        Prefer imported GLB meshes over procedural
      </label>
      <div className="search-row">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search web CC0…" />
        <button type="button" className="bar-btn" onClick={search}>
          Search
        </button>
      </div>
      <div className="row" style={{ marginBottom: 8, display: "flex", gap: 8 }}>
        <button type="button" className="bar-btn" onClick={() => setTab("local")}>
          Local / Registry
        </button>
        <button type="button" className="bar-btn" onClick={() => setTab("web")}>
          Web Results
        </button>
      </div>
      {status && <p style={{ fontSize: "0.75rem", color: "#c9a227" }}>{status}</p>}
      {tab === "local" ? (
        <ul className="asset-list">
          {local.map((a) => (
            <li key={a.id}>
              <span>
                <strong>{a.label}</strong>
                <br />
                <span style={{ color: "#b9a88a" }}>
                  {a.role} · {a.source}
                  {a.url ? ` · ${a.url}` : ""}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="asset-list">
          {hits.map((h) => (
            <li key={h.id}>
              <span>
                {h.name}
                <br />
                <span style={{ color: "#b9a88a" }}>{h.licence}</span>
              </span>
              <button type="button" className="bar-btn" onClick={() => fetchAsset(h)}>
                Fetch
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function guessRole(name: string): string {
  const n = name.toLowerCase();
  if (/desk|table/.test(n)) return "desk";
  if (/book|shelf/.test(n)) return "bookshelf";
  if (/chair/.test(n)) return "chair";
  if (/lamp|light|candle/.test(n)) return "lamp";
  if (/door/.test(n)) return "door";
  if (/chest|trunk/.test(n)) return "chest";
  if (/clock/.test(n)) return "clock";
  return "desk";
}
