import { useCallback, useEffect, useState } from "react";
import type { HiscoreRecord } from "@victorian/shared";
import { parseSeedKey, type SeedKeyParts } from "@victorian/shared";
import { formatHiscoreTime, formatPlayers } from "./hiscoresFormat";

type TabId = "solo" | "group" | "versus" | "map" | "featured";

type FeaturedSeed = {
  seedKey: string;
  seed: number;
  difficulty: string;
  theme: string;
  attempts: number;
  bestMs: number;
  bestPlayers: string[];
};

type Champion = { name: string; rating: number };

const TABS: { id: TabId; label: string }[] = [
  { id: "solo", label: "Solo Records" },
  { id: "group", label: "Co-Op Group" },
  { id: "versus", label: "Ranked Versus" },
  { id: "map", label: "This Map's Top Times" },
  { id: "featured", label: "Featured" },
];

const THEME_LABELS: Record<string, string> = {
  counting_house: "Counting House",
  apothecary: "Apothecary",
  library_vault: "Library Vault",
  haunted_graveyard: "Graveyard",
  misty_forest: "Misty Forest",
  dungeon_crypt: "Dungeon Crypt",
  saffron_bazaar: "Saffron Bazaar",
};

export type CompetePayload = SeedKeyParts & {
  ghostName?: string;
  ghostTimeMs?: number;
  as: "solo" | "coop" | "versus";
};

export type HiscoresDrawerProps = {
  open: boolean;
  onClose: () => void;
  activeSeedKey?: string;
  onCompete: (parts: CompetePayload) => void;
};

function competeAsForTab(tab: TabId): "solo" | "coop" | "versus" {
  if (tab === "group") return "coop";
  if (tab === "versus") return "versus";
  return "solo";
}

function partsFromRecord(r: HiscoreRecord): SeedKeyParts {
  return { seed: r.seed, difficulty: r.difficulty, theme: r.theme };
}

export function HiscoresDrawer({ open, onClose, activeSeedKey, onCompete }: HiscoresDrawerProps) {
  const [tab, setTab] = useState<TabId>("solo");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [records, setRecords] = useState<HiscoreRecord[]>([]);
  const [champions, setChampions] = useState<Champion[]>([]);
  const [featured, setFeatured] = useState<FeaturedSeed[]>([]);

  const loadTab = useCallback(async (id: TabId) => {
    setLoading(true);
    setError(null);
    setRecords([]);
    setChampions([]);
    setFeatured([]);
    try {
      if (id === "featured") {
        const res = await fetch("/api/hiscores/featured");
        if (!res.ok) throw new Error("Could not load featured chambers.");
        const data = (await res.json()) as { featured: FeaturedSeed[] };
        setFeatured(data.featured ?? []);
        return;
      }
      if (id === "map") {
        if (!activeSeedKey) {
          setError("No active map — enter a chamber first.");
          return;
        }
        const res = await fetch(`/api/hiscores/map/${encodeURIComponent(activeSeedKey)}`);
        if (!res.ok) throw new Error("Could not load map times.");
        const data = (await res.json()) as { records: HiscoreRecord[] };
        setRecords(data.records ?? []);
        return;
      }
      const category = id === "group" ? "group" : id === "versus" ? "versus" : "solo";
      const res = await fetch(`/api/hiscores?category=${category}`);
      if (!res.ok) throw new Error("Could not load leaderboard.");
      const data = (await res.json()) as { records: HiscoreRecord[] };
      setRecords(data.records ?? []);
      if (id === "versus") {
        const cr = await fetch("/api/hiscores?category=versus&view=ratings");
        if (cr.ok) {
          const cd = (await cr.json()) as { champions: Champion[] };
          setChampions(cd.champions ?? []);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Load failed");
    } finally {
      setLoading(false);
    }
  }, [activeSeedKey]);

  useEffect(() => {
    if (!open) return;
    void loadTab(tab);
  }, [open, tab, loadTab]);

  useEffect(() => {
    if (open && tab === "map" && !activeSeedKey) {
      setTab("solo");
    }
  }, [open, tab, activeSeedKey]);

  if (!open) return null;

  const showMapTab = !!activeSeedKey;

  return (
    <div className="modal-backdrop hiscores-backdrop" onClick={onClose}>
      <div
        className="hiscores-drawer panel"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-labelledby="hiscores-title"
      >
        <header className="hiscores-head">
          <div>
            <h2 id="hiscores-title">World Highscores</h2>
            <p className="hiscores-sub">Brass ledger of the swiftest gaslamp escapes.</p>
          </div>
          <button type="button" className="hiscores-close bar-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>

        <nav className="hiscores-tabs" role="tablist">
          {TABS.filter((t) => t.id !== "map" || showMapTab).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`hiscores-tab ${tab === t.id ? "active" : ""}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="hiscores-body">
          {loading && <p className="hiscores-muted">Consulting the ledger…</p>}
          {error && <p className="hiscores-error">{error}</p>}

          {tab === "versus" && champions.length > 0 && (
            <section className="hiscores-champions">
              <h3>Ranked Champions</h3>
              <ul className="hiscores-champ-list">
                {champions.map((c, i) => (
                  <li key={c.name}>
                    <span className="hiscores-rank">{i + 1}</span>
                    <span>{c.name}</span>
                    <span className="hiscores-rating">{c.rating} ELO</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!loading && tab === "featured" && (
            <ul className="hiscores-list">
              {featured.length === 0 && !error && (
                <li className="hiscores-muted">No featured chambers yet.</li>
              )}
              {featured.map((f) => {
                const parts = parseSeedKey(f.seedKey);
                return (
                  <li key={f.seedKey} className="hiscores-row panel">
                    <span className="hiscores-rank">◈</span>
                    <div className="hiscores-meta">
                      <strong>{THEME_LABELS[f.theme] ?? f.theme}</strong>
                      <span className="hiscores-muted">
                        {f.difficulty} · {f.attempts} attempts · best {formatHiscoreTime(f.bestMs)}
                      </span>
                      <span className="hiscores-players">{f.bestPlayers.join(" · ")}</span>
                    </div>
                    <button
                      type="button"
                      className="hiscores-compete"
                      disabled={!parts}
                      onClick={() => {
                        if (!parts) return;
                        onCompete({
                          ...parts,
                          ghostName: f.bestPlayers[0],
                          ghostTimeMs: f.bestMs,
                          as: "solo",
                        });
                        onClose();
                      }}
                    >
                      COMPETE
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {!loading && tab !== "featured" && (
            <ul className="hiscores-list">
              {records.map((r, i) => (
                <li key={r.id} className="hiscores-row panel">
                  <span className="hiscores-rank">{i + 1}</span>
                  <div className="hiscores-meta">
                    <span className="hiscores-time">{formatHiscoreTime(r.timeMs)}</span>
                    <span className="hiscores-muted">
                      {THEME_LABELS[r.theme] ?? r.theme} · {r.difficulty}
                      {r.ratingDelta != null ? ` · +${r.ratingDelta} ELO` : ""}
                    </span>
                    <span className="hiscores-players">{formatPlayers(r)}</span>
                  </div>
                  <button
                    type="button"
                    className="hiscores-compete"
                    onClick={() => {
                      onCompete({
                        ...partsFromRecord(r),
                        ghostName: r.players[0],
                        ghostTimeMs: r.timeMs,
                        as: competeAsForTab(tab),
                      });
                      onClose();
                    }}
                  >
                    COMPETE
                  </button>
                </li>
              ))}
              {!error && records.length === 0 && (
                <li className="hiscores-muted">No records inscribed yet.</li>
              )}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}