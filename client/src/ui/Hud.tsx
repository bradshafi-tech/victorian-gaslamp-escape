import { useEffect, useRef, useState } from "react";
import { formatSeed, makeSeedKey } from "@victorian/shared";
import { compass, Sight, useAim, useView, ViewSettings } from "../game/FirstPerson";
import { useGame } from "../state/gameStore";
import { PuzzleModal } from "./PuzzleModal";
import { AssetBrowser } from "./AssetBrowser";
import { Lobby } from "./Lobby";
import { HiscoresDrawer } from "./HiscoresDrawer";
import { formatHiscoreTime } from "./hiscoresFormat";
import { SOCIAL_EMOTES } from "../config/ualClips";
import { SpeechOverlay } from "./SpeechOverlay";
import { LoadingScreen } from "./LoadingScreen";
import { JumpScareOverlay } from "./JumpScareOverlay";

function useIsMobile(breakpoint = 768) {
  const [mobile, setMobile] = useState(() =>
    typeof window !== "undefined" ? window.matchMedia(`(max-width: ${breakpoint - 0.02}px)`).matches : false
  );
  useEffect(() => {
    const mq = window.matchMedia(`(max-width: ${breakpoint - 0.02}px)`);
    const onChange = () => setMobile(mq.matches);
    onChange();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [breakpoint]);
  return mobile;
}

export function Hud() {
  const state = useGame((s) => s.state);
  const roomCode = useGame((s) => s.roomCode);
  const mode = useGame((s) => s.mode);
  const toast = useGame((s) => s.toast);
  const puzzleResult = useGame((s) => s.puzzleResult);
  const clearPuzzleResult = useGame((s) => s.clearPuzzleResult);
  const hint = useGame((s) => s.hint);
  const lobbyOpen = useGame((s) => s.lobbyOpen);
  const roomLoading = useGame((s) => s.roomLoading);
  const assetDrawer = useGame((s) => s.assetDrawer);
  const escaped = state?.escaped;
  const rotate = useGame((s) => s.rotateCamera);
  const lanternHint = useGame((s) => s.lanternHint);
  const setAssetDrawer = useGame((s) => s.setAssetDrawer);
  const setLobbyOpen = useGame((s) => s.setLobbyOpen);
  const regen = useGame((s) => s.regen);
  const chat = useGame((s) => s.chat);
  const emote = useGame((s) => s.emote);
  const leaveCoop = useGame((s) => s.leaveCoop);
  const hoverProp = useGame((s) => s.hoverProp);
  const audioMuted = useGame((s) => s.audioMuted);
  const audioVolume = useGame((s) => s.audioVolume);
  const setAudioMuted = useGame((s) => s.setAudioMuted);
  const setAudioVolume = useGame((s) => s.setAudioVolume);
  const unlockAudio = useGame((s) => s.unlockAudio);
  const flareLantern = useGame((s) => s.flareLantern);
  const flareReadyAt = useGame((s) => s.flareReadyAt);
  const flareUntil = useGame((s) => s.flareUntil);
  const playMode = useGame((s) => s.playMode);
  const versusRivals = useGame((s) => s.versusRivals);
  const versusCountdownEndsAt = useGame((s) => s.versusCountdownEndsAt);
  const versusWinner = useGame((s) => s.versusWinner);
  const ghostTarget = useGame((s) => s.ghostTarget);
  const hiscoreSubmitted = useGame((s) => s.hiscoreSubmitted);
  const escapeTimeMs = useGame((s) => s.escapeTimeMs);
  const localPlayerId = useGame((s) => s.localPlayerId);
  const competeOnSeed = useGame((s) => s.competeOnSeed);
  const emitVersusReady = useGame((s) => s.emitVersusReady);
  const lanternMarks = useGame((s) => s.lanternMarks);
  const superiorStreak = useGame((s) => s.superiorStreak);
  const hintPenaltyMs = useGame((s) => s.hintPenaltyMs);
  const account = useGame((s) => s.account);
  const chatLog = useGame((s) => s.chatLog);
  const activePuzzle = useGame((s) => s.activePuzzle);
  const shoveCrate = useGame((s) => s.shoveCrate);
  const releaseCrate = useGame((s) => s.releaseCrate);
  const cameraCorner = useGame((s) => s.cameraCorner);
  const [hiscoresOpen, setHiscoresOpen] = useState(false);
  const [chatText, setChatText] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const chatInputRef = useRef<HTMLInputElement>(null);
  const chatLogRef = useRef<HTMLDivElement>(null);
  const mobile = useIsMobile();
  const [missionOpen, setMissionOpen] = useState(!mobile);
  const [menuOpen, setMenuOpen] = useState(!mobile);
  const [emotesOpen, setEmotesOpen] = useState(false);
  const [, setCountdownTick] = useState(0);
  useEffect(() => {
    if (!versusCountdownEndsAt) return;
    const id = window.setInterval(() => setCountdownTick((t) => t + 1), 250);
    return () => clearInterval(id);
  }, [versusCountdownEndsAt]);

  useEffect(() => {
    if (mobile) {
      setMissionOpen(false);
      setMenuOpen(false);
    }
  }, [mobile]);

  useEffect(() => {
    if (!state) return;
    const id = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - state.startedAt + hintPenaltyMs) / 1000));
    }, 500);
    return () => clearInterval(id);
  }, [state?.startedAt, state, hintPenaltyMs]);

  const pushingCrate =
    !!activePuzzle && state?.puzzles[activePuzzle.puzzleId]?.kind === "push_crate";

  const first = useView(s => s.first);
  const paused = !!(activePuzzle || puzzleResult || lobbyOpen || roomLoading || escaped || versusWinner ||
    assetDrawer || hiscoresOpen || emotesOpen || (mobile && (missionOpen || menuOpen)));
  useEffect(() => { useAim.setState({ paused }); }, [paused]);

  useEffect(() => {
    if (first) { setMissionOpen(false); setMenuOpen(false); }
  }, [first]);

  /** Use the nearest cardinal heading when gripping a crate. */
  const screenToWorldDir = (screen: "up" | "down" | "left" | "right"): "n" | "s" | "e" | "w" => {
    const maps: Record<number, Record<"up" | "down" | "left" | "right", "n" | "s" | "e" | "w">> = {
      0: { up: "n", down: "s", left: "w", right: "e" },
      1: { up: "e", down: "w", left: "n", right: "s" },
      2: { up: "s", down: "n", left: "e", right: "w" },
      3: { up: "w", down: "e", left: "s", right: "n" },
    };
    return maps[first ? compass() : ((cameraCorner % 4) + 4) % 4]![screen]!;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (pushingCrate && activePuzzle) {
        const slide = (screen: "up" | "down" | "left" | "right") => {
          e.preventDefault();
          shoveCrate(activePuzzle.propId, screenToWorldDir(screen));
        };
        if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") return slide("up");
        if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") return slide("down");
        if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") return slide("left");
        if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") return slide("right");
        if (e.key === "Escape") {
          e.preventDefault();
          releaseCrate();
          return;
        }
      }

      if (e.code === "KeyV" && !paused && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey)
        useView.setState({ first: !first });
      if (!first && (e.key === "q" || e.key === "Q")) rotate(-1);
      if (!first && (e.key === "e" || e.key === "E")) rotate(1);
      if (e.key === "f" || e.key === "F") flareLantern();
      // Enter focuses chat so you can keep speaking
      if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        chatInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    rotate, first, paused,
    flareLantern,
    pushingCrate,
    activePuzzle,
    shoveCrate,
    releaseCrate,
    cameraCorner,
  ]);

  useEffect(() => {
    const el = chatLogRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chatLog]);

  if (roomLoading) return <LoadingScreen />;
  if (lobbyOpen || !state) return <Lobby />;

  const solved = state.missions.filter((m) => m.done).length;
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");
  const flareReady = Date.now() >= flareReadyAt;
  const flaring = Date.now() < flareUntil;
  const shortName =
    state.layout.name.length > 22 ? `${state.layout.name.slice(0, 20)}…` : state.layout.name;
  const activeSeedKey = makeSeedKey(state.layout.seed, state.layout.difficulty, state.layout.theme);
  const rivalsHud = versusRivals.filter((r) => r.playerId !== localPlayerId);

  const sendChat = () => {
    const t = chatText.trim();
    if (!t) return;
    chat(t);
    setChatText("");
    requestAnimationFrame(() => chatInputRef.current?.focus());
  };

  return (
    <div className={`hud ${mobile ? "hud-mobile" : ""}`}>
      <SpeechOverlay />
      {first && <Sight />}
      <div className="hud-top-bar">
        {/* Mission panel */}
        <div className={`hud-mission panel ${missionOpen ? "expanded" : "collapsed"}`}>
          {missionOpen ? (
            <>
              <div className="hud-panel-head">
                <h1 title={state.layout.name}>{state.layout.name}</h1>
                <button
                  type="button"
                  className="panel-toggle"
                  aria-label="Minimize missions"
                  onClick={() => setMissionOpen(false)}
                >
                  —
                </button>
              </div>
              <div className="hud-meta">
                {roomCode ? (
                  <>
                    <span>Code {roomCode}</span>
                    <button type="button" onClick={() => navigator.clipboard?.writeText(roomCode)}>
                      Copy Invite
                    </button>
                  </>
                ) : playMode === "versus" ? (
                  <span>Ranked Versus</span>
                ) : (
                  <span>Solo Escape</span>
                )}
                <span>{state.layout.difficulty}</span>
                <span>{state.layout.shape.replace("_", "-")}</span>
                <span title="Shareable room seed">Seed {formatSeed(state.layout.seed)}</span>
                <span>
                  Mysteries {solved}/{state.missions.length}
                </span>
                <span>
                  ⏱ {mm}:{ss}
                </span>
              </div>
              <ul className="missions">
                {state.missions.map((m) => (
                  <li key={m.id} className={m.done ? "done" : ""}>
                    {m.done ? "✓" : "○"} {m.label}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <button
              type="button"
              className="mission-pill"
              onClick={() => {
                setMissionOpen(true);
                if (mobile) setMenuOpen(false);
              }}
            >
              <span className="pill-title">{shortName}</span>
              <span className="pill-meta">
                {solved}/{state.missions.length} · ⏱ {mm}:{ss}
              </span>
              <span className="panel-toggle" aria-hidden>
                +
              </span>
            </button>
          )}
        </div>

        <button
          type="button"
          className="hiscores-hud-btn panel bar-btn"
          onClick={() => setHiscoresOpen(true)}
        >
          Highscores
        </button>

        {/* Controls drawer */}
        <div className={`hud-controls ${menuOpen ? "expanded" : "collapsed"}`}>
          {menuOpen ? (
            <div className="hud-controls-stack panel">
              <div className="hud-panel-head">
                <span className="controls-label">Chamber Controls</span>
                <button
                  type="button"
                  className="panel-toggle"
                  aria-label="Minimize controls"
                  onClick={() => setMenuOpen(false)}
                >
                  —
                </button>
              </div>
              <div className="audio-controls">
                <button
                  type="button"
                  className="bar-btn"
                  onClick={() => {
                    unlockAudio();
                    setAudioMuted(!audioMuted);
                  }}
                  title={audioMuted ? "Unmute chamber" : "Mute chamber"}
                >
                  {audioMuted ? "Muted" : "Sound"}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={audioMuted ? 0 : audioVolume}
                  aria-label="Volume"
                  onChange={(e) => {
                    unlockAudio();
                    const v = Number(e.target.value);
                    setAudioVolume(v);
                    if (v > 0 && audioMuted) setAudioMuted(false);
                  }}
                />
              </div>
              <div className="emotes-drawer">
                <button
                  type="button"
                  className={`bar-btn emotes-toggle ${emotesOpen ? "active" : ""}`}
                  onClick={() => setEmotesOpen((v) => !v)}
                  aria-expanded={emotesOpen}
                >
                  Emotes {emotesOpen ? "▴" : "▾"}
                </button>
                {emotesOpen && (
                  <div className="emotes-list" role="menu">
                    {SOCIAL_EMOTES.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        className="emote-item"
                        role="menuitem"
                        onClick={() => emote(s.clip)}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <ViewSettings />
              {!first && <><button type="button" onClick={() => rotate(-1)}>
                Rotate View Q
              </button>
              <button type="button" onClick={() => rotate(1)}>
                Rotate View E
              </button></>}
              <button
                type="button"
                className={flaring ? "flare-active" : ""}
                disabled={!flareReady && !flaring}
                onClick={flareLantern}
                title="Lantern Flare (F)"
              >
                Lantern Flare F
              </button>
              <div className="marks-row" title={account ? `Signed in as ${account.username}` : "Free play"}>
                <span className="marks-label">Lantern Marks</span>
                <strong>{lanternMarks}</strong>
                {superiorStreak > 0 && <span className="marks-streak">★{superiorStreak}</span>}
              </div>
              <button type="button" onClick={lanternHint} title="Costs 100 marks · +30s">
                Lantern Hint (−100)
              </button>
              <button type="button" onClick={() => setAssetDrawer(true)}>
                Asset Browser
              </button>
              <button type="button" onClick={() => setLobbyOpen(true)}>
                Co-Op Lobby
              </button>
              <button type="button" onClick={() => regen()}>
                Generate New Room
              </button>
              {(mode === "coop" || mode === "versus") && (
                <button type="button" onClick={leaveCoop}>
                  Leave Room
                </button>
              )}
              {playMode === "versus" && (
                <button type="button" onClick={emitVersusReady}>
                  Signal Ready (Versus)
                </button>
              )}
            </div>
          ) : (
            <div className="controls-pill panel">
              <button
                type="button"
                className="pill-icon"
                title={audioMuted ? "Unmute" : "Mute"}
                onClick={() => {
                  unlockAudio();
                  setAudioMuted(!audioMuted);
                }}
              >
                {audioMuted ? "Muted" : "🔊"}
              </button>
              <button
                type="button"
                className="pill-icon"
                title="Open menu"
                onClick={() => {
                  setMenuOpen(true);
                  if (mobile) setMissionOpen(false);
                }}
              >
                ⚙ +
              </button>
            </div>
          )}
        </div>
      </div>

      {mobile && (missionOpen || menuOpen) && (
        <button
          type="button"
          className="hud-sheet-backdrop"
          aria-label="Close panel"
          onClick={() => {
            setMissionOpen(false);
            setMenuOpen(false);
          }}
        />
      )}

      {ghostTarget && (
        <div className="ghost-banner panel" role="status">
          <span>
            Ghost target: <strong>{ghostTarget.name}</strong> — {formatHiscoreTime(ghostTarget.timeMs)}
          </span>
        </div>
      )}

      {playMode === "versus" && (versusCountdownEndsAt || rivalsHud.length > 0) && (
        <div className="versus-hud panel">
          {versusCountdownEndsAt && Date.now() < versusCountdownEndsAt && (
            <p className="versus-countdown">
              Race starts in {Math.max(0, Math.ceil((versusCountdownEndsAt - Date.now()) / 1000))}…
            </p>
          )}
          {rivalsHud.map((r) => (
            <div key={r.playerId} className="versus-rival">
              <span className="versus-rival-name">{r.name}</span>
              <span className="versus-rival-stat">
                Clues {r.clues}/{r.cluesTotal}
              </span>
              <div className="versus-rival-bar">
                <div className="versus-rival-fill" style={{ width: `${r.solvedPct}%` }} />
              </div>
              <span className="versus-rival-pct">{Math.round(r.solvedPct)}%</span>
              {r.escaped && <span className="versus-escaped">Escaped</span>}
            </div>
          ))}
        </div>
      )}

      {versusWinner && (
        <div className="versus-winner-toast panel" role="status">
          {versusWinner.playerId === localPlayerId ? (
            <span>
              You won in {formatHiscoreTime(versusWinner.timeMs)}
              {versusWinner.ratingDelta != null ? ` (+${versusWinner.ratingDelta} ELO)` : ""}
            </span>
          ) : (
            <span>
              {versusWinner.name} won in {formatHiscoreTime(versusWinner.timeMs)}
            </span>
          )}
        </div>
      )}

      {hoverProp && (
        <div className={`prop-tooltip panel ${hoverProp.label.startsWith("Too dark") ? "dark" : ""}`} role="status">
          {hoverProp.label}
        </div>
      )}

      <div className="hud-bottom">
        {pushingCrate && activePuzzle && (
          <div className="push-pad panel" role="group" aria-label="Slide crate">
            <div className="push-pad-label">Sliding crate — push, pull, or strafe</div>
            <p className="push-pad-goal">
              Goal: slide onto the <strong>glowing brass plate</strong> on the floor
            </p>
            <div className="push-grid">
              <span />
              <button
                type="button"
                className="bar-btn"
                onClick={() => shoveCrate(activePuzzle.propId, screenToWorldDir("up"))}
              >
                ↑
              </button>
              <span />
              <button
                type="button"
                className="bar-btn"
                onClick={() => shoveCrate(activePuzzle.propId, screenToWorldDir("left"))}
              >
                ←
              </button>
              <button type="button" className="bar-btn" onClick={() => releaseCrate()}>
                Release
              </button>
              <button
                type="button"
                className="bar-btn"
                onClick={() => shoveCrate(activePuzzle.propId, screenToWorldDir("right"))}
              >
                →
              </button>
              <span />
              <button
                type="button"
                className="bar-btn"
                onClick={() => shoveCrate(activePuzzle.propId, screenToWorldDir("down"))}
              >
                ↓
              </button>
              <span />
            </div>
            <p className="push-pad-hint">Arrow keys / WASD · Esc to let go</p>
          </div>
        )}
        <div className="hotbar panel">
          {state.inventory.map((slot, i) => {
            const item = state.layout.items.find((it) => it.id === slot);
            return (
              <div className="slot" key={i} title={item?.name || "Empty"}>
                {item ? item.icon : ""}
                {item && <span>{item.name}</span>}
              </div>
            );
          })}
        </div>
        <div
          className="chat-bar panel"
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {chatLog.length > 0 && (
            <div className="chat-log" ref={chatLogRef} aria-live="polite">
              {chatLog.slice(-12).map((line) => (
                <div key={line.id} className="chat-log-line">
                  <span className="chat-log-name">{line.name}:</span>{" "}
                  <span className="chat-log-text">{line.text}</span>
                </div>
              ))}
            </div>
          )}
          <div className="chat-row">
            <input
              ref={chatInputRef}
              value={chatText}
              placeholder="Whisper a remark… (Enter)"
              maxLength={80}
              autoComplete="off"
              onChange={(e) => setChatText(e.target.value.slice(0, 80))}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") {
                  e.preventDefault();
                  sendChat();
                }
                if (e.key === "Escape") {
                  (e.target as HTMLInputElement).blur();
                }
              }}
            />
            <button type="button" className="bar-btn" onClick={sendChat}>
              Say
            </button>
          </div>
        </div>
      </div>

      <PuzzleModal />
      <JumpScareOverlay />
      {assetDrawer && <AssetBrowser />}
      {toast && <div className="toast">{toast}</div>}
      {hint && (
        <div className="toast" style={{ transform: "translate(-50%, 80%)" }}>
          {hint}
        </div>
      )}

      {puzzleResult && (
        <div
          className={`puzzle-result-banner ${puzzleResult.ok ? "ok" : "fail"}`}
          onClick={clearPuzzleResult}
          role="status"
        >
          <div className="panel">
            <h2>{puzzleResult.ok ? "Mechanism Yields" : "Not Quite"}</h2>
            <p>{puzzleResult.message}</p>
            <button type="button" className="bar-btn" onClick={clearPuzzleResult}>
              Continue
            </button>
          </div>
        </div>
      )}

      {escaped && (
        <div className="escape-banner">
          <div className="panel">
            <h2>You Have Escaped</h2>
            <p style={{ color: "#b9a88a" }}>
              {escapeTimeMs != null && <>Time {formatHiscoreTime(escapeTimeMs)}. </>}
              {mode === "solo" && (
                <>
                  {hiscoreSubmitted
                    ? "Your solo time is inscribed on the world ledger."
                    : "Recording your time on the ledger…"}
                  {" "}
                </>
              )}
              The iron door yields. Another gaslamp chamber awaits.
            </p>
            <button type="button" className="bar-btn" onClick={() => regen()}>
              Generate New Room
            </button>
          </div>
        </div>
      )}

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
