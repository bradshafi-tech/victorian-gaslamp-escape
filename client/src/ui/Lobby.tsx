import { useState } from "react";
import { useGame } from "../state/gameStore";
import type { Difficulty, RoomTheme } from "@victorian/shared";
import { makeSeedKey } from "@victorian/shared";
import { CharacterPreview } from "./CharacterPreview";
import { HiscoresDrawer } from "./HiscoresDrawer";
import { HINT_COST } from "../state/account";

const COAT_SWATCHES = [
  { id: "midnight", label: "Midnight Charcoal", color: "#1a1e24" },
  { id: "oxblood", label: "Oxblood Velvet", color: "#5c1219" },
  { id: "emerald", label: "Emerald Brocade", color: "#1a4a38" },
  { id: "navy", label: "Royal Navy", color: "#1a2744" },
  { id: "plum", label: "Plum Damask", color: "#4a2040" },
  { id: "chestnut", label: "Chestnut Tweed", color: "#5a3a22" },
] as const;

const HAIR_SWATCHES = [
  { id: "raven", label: "Raven Black", color: "#1a1210" },
  { id: "silver", label: "Silver Fox", color: "#c8c4bc" },
  { id: "auburn", label: "Auburn Copper", color: "#8a3a1a" },
  { id: "ash", label: "Ash Blonde", color: "#c4b08a" },
  { id: "brown", label: "Chestnut Brown", color: "#3a2a1a" },
  { id: "frost", label: "Frost White", color: "#efe8dc" },
] as const;

const DIFFICULTY_CARDS: {
  id: Difficulty;
  title: string;
  stars: string;
  blurb: string;
}[] = [
  {
    id: "apprentice",
    title: "Apprentice",
    stars: "★",
    blurb: "Guided Clues · Single Chamber",
  },
  {
    id: "investigator",
    title: "Investigator",
    stars: "★★",
    blurb: "Deductive Ciphers · Multi-Step Locks",
  },
  {
    id: "mastermind",
    title: "Mastermind",
    stars: "★★★",
    blurb: "Complex Riddles · Divided Manor Suite",
  },
];

const THEME_PILLS: { id: RoomTheme | "random"; label: string; icon: string }[] = [
  { id: "random", label: "Random Map", icon: "◈" },
  { id: "counting_house", label: "Counting House", icon: "⚖" },
  { id: "apothecary", label: "Apothecary", icon: "⚗" },
  { id: "library_vault", label: "Library & Vault", icon: "📚" },
  { id: "haunted_graveyard", label: "Graveyard", icon: "🪦" },
  { id: "misty_forest", label: "Misty Forest", icon: "🌲" },
  { id: "dungeon_crypt", label: "Dungeon Crypt", icon: "🕯" },
  { id: "saffron_bazaar", label: "Saffron Bazaar", icon: "🪔" },
];

function nearestSwatch(color: string, list: readonly { color: string }[]) {
  const hex = color.toLowerCase();
  return list.find((s) => s.color.toLowerCase() === hex)?.color ?? list[0]!.color;
}

export function Lobby() {
  const appearance = useGame((s) => s.appearance);
  const setAppearance = useGame((s) => s.setAppearance);
  const difficulty = useGame((s) => s.difficulty);
  const setDifficulty = useGame((s) => s.setDifficulty);
  const startSolo = useGame((s) => s.startSolo);
  const startTestKitchen = useGame((s) => s.startTestKitchen);
  const createCoop = useGame((s) => s.createCoop);
  const joinCoop = useGame((s) => s.joinCoop);
  const setLobbyOpen = useGame((s) => s.setLobbyOpen);
  const competeOnSeed = useGame((s) => s.competeOnSeed);
  const mpSubMode = useGame((s) => s.mpSubMode);
  const setMpSubMode = useGame((s) => s.setMpSubMode);
  const state = useGame((s) => s.state);
  const account = useGame((s) => s.account);
  const lanternMarks = useGame((s) => s.lanternMarks);
  const superiorStreak = useGame((s) => s.superiorStreak);
  const register = useGame((s) => s.register);
  const login = useGame((s) => s.login);
  const logout = useGame((s) => s.logout);
  const [code, setCode] = useState("");
  const [theme, setTheme] = useState<RoomTheme | "random">("random");
  const [hiscoresOpen, setHiscoresOpen] = useState(false);
  const [authUser, setAuthUser] = useState("");
  const [authPass, setAuthPass] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const roomTheme = theme === "random" ? undefined : theme;
  const activeSeedKey =
    state?.layout != null
      ? makeSeedKey(state.layout.seed, state.layout.difficulty, state.layout.theme)
      : undefined;

  const coatActive = nearestSwatch(appearance.coat, COAT_SWATCHES);
  const hairActive = nearestSwatch(appearance.hair || "#3a2a1a", HAIR_SWATCHES);

  return (
    <div className="lobby">
      <div className="lobby-wardrobe panel">
        <header className="lobby-header">
          <h1>Victorian Gaslamp Escape</h1>
          <p className="sub">
            Step into gaslit Victorian parlors, decode hidden ciphers, and unravel intricate
            clockwork mysteries before the final bell tolls.
          </p>
        </header>

        <div className="lobby-split">
          {/* Left — 3D showcase */}
          <aside className="lobby-stage">
            <CharacterPreview appearance={appearance} />
            <div className="nameplate">
              <label htmlFor="display-name">Calling Card</label>
              <input
                id="display-name"
                className="nameplate-input"
                value={appearance.name}
                maxLength={16}
                onChange={(e) => setAppearance({ name: e.target.value.slice(0, 16) })}
                placeholder="Enter your name..."
                disabled={!!account}
              />
            </div>
            <div className="marks-badge panel">
              <span>Lantern Marks</span>
              <strong>{lanternMarks}</strong>
              {superiorStreak > 0 && <em>Superior ★{superiorStreak}</em>}
              <small>Hints cost {HINT_COST} · +30s</small>
            </div>
            <div className="auth-panel panel">
              {account ? (
                <>
                  <p className="auth-status">
                    Signed in as <strong>{account.username}</strong>
                  </p>
                  <button type="button" className="bar-btn" onClick={logout}>
                    Sign out (free play)
                  </button>
                </>
              ) : (
                <>
                  <p className="auth-status">Account (optional) — or free play with a calling card</p>
                  <input
                    className="nameplate-input"
                    placeholder="Username"
                    value={authUser}
                    maxLength={16}
                    onChange={(e) => setAuthUser(e.target.value)}
                    autoComplete="username"
                  />
                  <input
                    className="nameplate-input"
                    type="password"
                    placeholder="Password"
                    value={authPass}
                    onChange={(e) => setAuthPass(e.target.value)}
                    autoComplete="current-password"
                  />
                  {authError && <p className="auth-error">{authError}</p>}
                  <div className="auth-actions">
                    <button
                      type="button"
                      className="bar-btn"
                      disabled={authBusy}
                      onClick={() => {
                        setAuthBusy(true);
                        setAuthError(null);
                        void login(authUser, authPass)
                          .catch((e) => setAuthError(e instanceof Error ? e.message : "Login failed"))
                          .finally(() => setAuthBusy(false));
                      }}
                    >
                      Sign in
                    </button>
                    <button
                      type="button"
                      className="bar-btn"
                      disabled={authBusy}
                      onClick={() => {
                        setAuthBusy(true);
                        setAuthError(null);
                        void register(authUser, authPass)
                          .catch((e) => setAuthError(e instanceof Error ? e.message : "Register failed"))
                          .finally(() => setAuthBusy(false));
                      }}
                    >
                      Register
                    </button>
                  </div>
                </>
              )}
            </div>
          </aside>

          {/* Right — wardrobe controls */}
          <section className="lobby-controls">
            <div className="wardrobe-block">
              <h3>Detective</h3>
              <div className="pill-row" role="listbox" aria-label="Body">
                {(
                  [
                    { id: "male" as const, label: "Gentleman" },
                    { id: "female" as const, label: "Lady" },
                  ]
                ).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`style-pill ${(appearance.body ?? "female") === b.id ? "active" : ""}`}
                    onClick={() => setAppearance({ body: b.id })}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="wardrobe-block">
              <h3>Coat Fabric</h3>
              <div className="swatch-row" role="listbox" aria-label="Coat colour">
                {COAT_SWATCHES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`swatch ${coatActive === s.color ? "active" : ""}`}
                    style={{ background: s.color }}
                    title={s.label}
                    aria-label={s.label}
                    onClick={() => setAppearance({ coat: s.color })}
                  />
                ))}
              </div>
            </div>

            <div className="wardrobe-block">
              <h3>Hair</h3>
              <div className="swatch-row" role="listbox" aria-label="Hair colour">
                {HAIR_SWATCHES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`swatch ${hairActive === s.color ? "active" : ""}`}
                    style={{ background: s.color }}
                    title={s.label}
                    aria-label={s.label}
                    onClick={() => setAppearance({ hair: s.color })}
                  />
                ))}
              </div>
            </div>

            <div className="wardrobe-block">
              <h3>Difficulty</h3>
              <div className="tier-cards">
                {DIFFICULTY_CARDS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className={`tier-card ${difficulty === d.id ? "active" : ""}`}
                    onClick={() => setDifficulty(d.id)}
                  >
                    <span className="tier-stars">{d.stars}</span>
                    <span className="tier-title">{d.title}</span>
                    <span className="tier-blurb">{d.blurb}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="wardrobe-block">
              <h3>Chamber</h3>
              <div className="pill-row theme-pills">
                {THEME_PILLS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`style-pill ${theme === t.id ? "active" : ""}`}
                    onClick={() => setTheme(t.id)}
                  >
                    <span className="pill-icon">{t.icon}</span>
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>

        <footer className="lobby-footer">
          <button
            type="button"
            className="cta-primary"
            onClick={() => startSolo(theme === "random" ? undefined : theme)}
          >
            Enter Solo Mystery
          </button>

          <button
            type="button"
            className="cta-secondary"
            title="Bright chamber with every puzzle including push crate"
            onClick={() => startTestKitchen()}
          >
            QA Test Kitchen (All Puzzles · Bright)
          </button>

          <button type="button" className="cta-ghost hiscores-lobby-btn" onClick={() => setHiscoresOpen(true)}>
            World Highscores
          </button>

          <div className="coop-bar">
            <div className="coop-bar-label">Multiplayer Expedition (2–6 Players)</div>
            <div className="pill-row mp-mode-row">
              <button
                type="button"
                className={`style-pill ${mpSubMode === "coop" ? "active" : ""}`}
                onClick={() => setMpSubMode("coop")}
              >
                Co-Op Group
              </button>
              <button
                type="button"
                className={`style-pill ${mpSubMode === "versus" ? "active" : ""}`}
                onClick={() => setMpSubMode("versus")}
              >
                Ranked Versus
              </button>
            </div>
            <div className="coop-bar-row">
              <button
                type="button"
                className="cta-secondary"
                onClick={() => createCoop({ playMode: mpSubMode, theme: roomTheme })}
              >
                {mpSubMode === "versus" ? "Host Versus Race" : "Host Co-Op Room"}
              </button>
              <div className="join-row">
                <input
                  className="join-code"
                  value={code}
                  maxLength={4}
                  placeholder="ENTER 4-LETTER CODE"
                  onChange={(e) =>
                    setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4))
                  }
                />
                <button
                  type="button"
                  className="cta-join"
                  onClick={() => joinCoop(code)}
                  disabled={code.length < 4}
                >
                  Join
                </button>
              </div>
            </div>
          </div>

          {state && (
            <button type="button" className="cta-ghost" onClick={() => setLobbyOpen(false)}>
              Return to Chamber
            </button>
          )}
        </footer>
      </div>

      <HiscoresDrawer
        open={hiscoresOpen}
        onClose={() => setHiscoresOpen(false)}
        activeSeedKey={activeSeedKey}
        onCompete={(payload) => {
          const { as, ghostName, ghostTimeMs, ...parts } = payload;
          competeOnSeed({ ...parts, as, ghostName, ghostTimeMs });
        }}
      />
    </div>
  );
}
