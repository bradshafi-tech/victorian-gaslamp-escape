import { useMemo, useState } from "react";
import { useGame } from "../state/gameStore";
import {
  CryptexPuzzle,
  DeductionLockPuzzle,
  GearTrainPuzzle,
  OrganChimePuzzle,
  PipeFlowPuzzle,
  PotionBalancePuzzle,
  SlidingPortraitPuzzle,
  SwitchboardPuzzle,
} from "../components/puzzles";

export function PuzzleModal() {
  const active = useGame((s) => s.activePuzzle);
  const state = useGame((s) => s.state);
  const submit = useGame((s) => s.submitPuzzle);
  const close = useGame((s) => s.closePuzzle);

  if (!active || !state) return null;
  const puzzle = state.puzzles[active.puzzleId];
  if (!puzzle) return null;

  if (puzzle.kind === "inspect_clue" && puzzle.solved) {
    return (
      <div className="modal-backdrop" onClick={close}>
        <div className="modal panel" onClick={(e) => e.stopPropagation()}>
          <h2>{puzzle.label}</h2>
          <p>{puzzle.clueText}</p>
          <div className="actions">
            <button type="button" className="bar-btn" onClick={close}>
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  const auto =
    puzzle.kind === "inspect_clue" ||
    puzzle.kind === "exit_door" ||
    puzzle.kind === "dual_plates" ||
    puzzle.kind === "dual_levers" ||
    puzzle.kind === "item_combine" ||
    puzzle.kind === "interior_lock" ||
    puzzle.kind === "world_pickup" ||
    puzzle.kind === "deliver_item" ||
    puzzle.kind === "push_crate"; // world shove — no modal
  if (auto) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal panel">
        <h2>{puzzle.label}</h2>
        {puzzle.clueText && <p>{puzzle.clueText}</p>}
        {puzzle.kind === "combo_safe" && (
          <ComboSafe
            initial={(puzzle.progress.digits as number[]) || [0, 0, 0]}
            onSubmit={(digits) => submit({ digits })}
            onClose={close}
          />
        )}
        {puzzle.kind === "clock_hands" && (
          <ClockHands
            hour={Number(puzzle.progress.hour ?? 12)}
            minute={Number(puzzle.progress.minute ?? 0)}
            onSubmit={(hour, minute) => submit({ hour, minute })}
            onClose={close}
          />
        )}
        {puzzle.kind === "book_order" && (
          <BookOrder
            order={(puzzle.progress.order as string[]) || (puzzle.solution.order as string[]) || ["Avarice", "Charity", "Memory"]}
            titles={puzzle.id === "ward_register" ? ["Ada","Kit","Nell","Silas"] :
              (puzzle.solution.order as string[]) || ["Avarice", "Charity", "Memory"]}
            onSubmit={(order) => submit({ order })}
            onClose={close}
          />
        )}
        {puzzle.kind === "gas_valve" && (
          <GasValves
            valves={(puzzle.progress.valves as number[]) || [0, 0, 0]}
            onSubmit={(valves) => submit({ valves })}
            onClose={close}
          />
        )}
        {puzzle.kind === "astrolabe" && (
          <Astrolabe
            planet={String(puzzle.progress.planet ?? "Mars")}
            degree={Number(puzzle.progress.degree ?? 0)}
            onSubmit={(planet, degree) => submit({ planet, degree })}
            onClose={close}
          />
        )}
        {puzzle.kind === "cipher_wheel" && (
          <Cipher
            onSubmit={(guess) => submit({ guess })}
            onClose={close}
          />
        )}
        {puzzle.kind === "music_sequence" && (
          <Music
            wantLen={((puzzle.solution.notes as string[]) || []).length || 3}
            notes={["C", "D", "E", "F", "G", "A"]}
            onSubmit={(notes) => submit({ notes })}
            onClose={close}
          />
        )}
        {puzzle.kind === "balance_scale" && (
          <Balance
            target={Number(puzzle.solution.target)}
            onSubmit={(weights) => submit({ weights })}
            onClose={close}
          />
        )}
        {puzzle.kind === "candle_sequence" && (
          <CandleSeq
            count={((puzzle.solution.order as number[]) || [0, 1, 2]).length}
            lit={(puzzle.progress.lit as number[]) || []}
            onSubmit={(lit) => submit({ lit })}
            onClose={close}
          />
        )}
        {puzzle.kind === "gear_network" && (
          <GearNet
            path={(puzzle.progress.path as number[]) || [0, 0, 0]}
            onSubmit={(path) => submit({ path })}
            onClose={close}
          />
        )}
        {puzzle.kind === "portrait_dial" && (
          <PortraitDial
            facing={Number(puzzle.progress.facing ?? 0)}
            onSubmit={(facing) => submit({ facing })}
            onClose={close}
          />
        )}
        {puzzle.kind === "color_mix" && (
          <ColorMix
            selected={(puzzle.progress.colors as string[]) || []}
            onSubmit={(colors) => submit({ colors })}
            onClose={close}
          />
        )}
        {puzzle.kind === "periscope_coop" && (
          <Periscope
            onHold={() => submit({ holding: true })}
            onCode={(code) => submit({ holding: true, code })}
            onClose={close}
          />
        )}
        {puzzle.kind === "sliding_portrait" && (
          <SlidingPortraitPuzzle
            payload={{ n: Number(puzzle.solution.n ?? (state.layout.difficulty === "apprentice" ? 4 : 5)) }}
            solution={{}}
            seed={state.layout.seed}
            onSolved={() => submit({ solved: true })}
            onClose={close}
          />
        )}
        {puzzle.kind === "pipe_flow" && (
          <PipeFlowPuzzle
            payload={{ size: (Number(puzzle.solution.size ?? 4) as 4 | 5) }}
            solution={{}}
            seed={state.layout.seed}
            onSolved={() => submit({ solved: true })}
            onClose={close}
          />
        )}
        {puzzle.kind === "cryptex" && (
          <CryptexPuzzle
            payload={{ rings: String(puzzle.solution.word ?? "FOG").length }}
            solution={{ word: String(puzzle.solution.word ?? "FOG") }}
            seed={state.layout.seed}
            onSolved={() => submit({ solved: true })}
            onClose={close}
          />
        )}
        {puzzle.kind === "deduction_lock" && (
          <DeductionLockPuzzle
            payload={{}}
            solution={{ code: (puzzle.solution.code as number[]) ?? [1, 2, 3, 4] }}
            seed={state.layout.seed}
            onSolved={() => submit({ solved: true })}
            onClose={close}
          />
        )}
        {puzzle.kind === "organ_chime" && (
          <OrganChimePuzzle
            payload={{}}
            solution={{ notes: (puzzle.solution.notes as string[]) ?? ["C", "E", "G"] }}
            seed={state.layout.seed}
            onSolved={() => submit({ solved: true })}
            onClose={close}
          />
        )}
        {puzzle.kind === "gear_train" && (
          <>
            {puzzle.requiresItemId === "gear_cog" &&
              !state.inventory.includes("gear_cog") && (
                <p style={{ color: "#d4a074", marginBottom: "0.75rem" }}>
                  You need a gear cog in your hotbar first — solve another chamber puzzle that
                  grants one (crate, pipes, books, hearth…), or pick up a loose cog if one was
                  placed.
                </p>
              )}
            <GearTrainPuzzle
              payload={{}}
              solution={{ pegs: (puzzle.solution.pegs as [number, number, number]) ?? [0, 1, 2] }}
              seed={state.layout.seed}
              onSolved={() => submit({ solved: true })}
              onClose={close}
            />
          </>
        )}
        {puzzle.kind === "potion_balance" && (
          <PotionBalancePuzzle
            payload={{
              jugs: (puzzle.solution.jugs as [number, number]) ?? [3, 5],
              target: Number(puzzle.solution.target ?? 4),
            }}
            solution={{}}
            seed={state.layout.seed}
            onSolved={() => submit({ solved: true })}
            onClose={close}
          />
        )}
        {puzzle.kind === "switchboard" && (
          <SwitchboardPuzzle
            payload={{ bits: Number(puzzle.solution.bits ?? 4) }}
            solution={{ mask: Number(puzzle.solution.mask ?? 5) }}
            seed={state.layout.seed}
            onSolved={() => submit({ solved: true })}
            onClose={close}
          />
        )}
        {puzzle.kind === "emote_rite" && (
          <EmoteRiteHint
            emote={String(puzzle.solution.emote ?? "wave")}
            clue={puzzle.clueText}
            onClose={close}
          />
        )}
      </div>
    </div>
  );
}

function EmoteRiteHint({
  emote,
  clue,
  onClose,
}: {
  emote: string;
  clue?: string;
  onClose: () => void;
}) {
  return (
    <div>
      <p className="hint">
        {clue || `Stand beside the bust and open Emotes ▾ — perform “${emote}”.`}
      </p>
      <p className="meta">Required gesture: <strong>{emote}</strong></p>
      <div className="actions">
        <button type="button" className="bar-btn" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}

function ComboSafe({
  initial,
  onSubmit,
  onClose,
}: {
  initial: number[];
  onSubmit: (d: number[]) => void;
  onClose: () => void;
}) {
  const [digits, setDigits] = useState(initial);
  return (
    <>
      <p>Dial the brass tumblers.</p>
      <div className="row">
        {digits.map((d, i) => (
          <input
            key={i}
            type="number"
            min={0}
            max={9}
            value={d}
            onChange={(e) => {
              const next = [...digits];
              next[i] = Math.max(0, Math.min(9, Number(e.target.value) || 0));
              setDigits(next);
            }}
          />
        ))}
      </div>
      <Actions onClose={onClose} onOk={() => onSubmit(digits)} okLabel="Try Combination" />
    </>
  );
}

function ClockHands({
  hour,
  minute,
  onSubmit,
  onClose,
}: {
  hour: number;
  minute: number;
  onSubmit: (h: number, m: number) => void;
  onClose: () => void;
}) {
  const [h, setH] = useState(hour);
  const [m, setM] = useState(minute);
  return (
    <>
      <p>Set the grandfather clock.</p>
      <div className="row">
        <label>Hour</label>
        <input type="number" min={1} max={12} value={h} onChange={(e) => setH(Number(e.target.value))} />
        <label>Minute</label>
        <select value={m} onChange={(e) => setM(Number(e.target.value))}>
          {[0, 15, 30, 45].map((v) => (
            <option key={v} value={v}>
              {String(v).padStart(2, "0")}
            </option>
          ))}
        </select>
      </div>
      <Actions onClose={onClose} onOk={() => onSubmit(h, m)} okLabel="Set Hands" />
    </>
  );
}

function BookOrder({
  order,
  titles,
  onSubmit,
  onClose,
}: {
  order: string[];
  titles: string[];
  onSubmit: (o: string[]) => void;
  onClose: () => void;
}) {
  const [list, setList] = useState(order);
  const opts = useMemo(() => titles, [titles]);
  return (
    <>
      <p>Pull the mahogany book-levers into order.</p>
      <div className="row" style={{ flexDirection: "column", alignItems: "stretch" }}>
        {list.map((b, i) => (
          <select
            key={i}
            value={b}
            style={{ width: "100%" }}
            onChange={(e) => {
              const next = [...list];
              next[i] = e.target.value;
              setList(next);
            }}
          >
            {opts.map((t) => (
              <option key={t} value={t}>
                {i + 1}. {t}
              </option>
            ))}
          </select>
        ))}
      </div>
      <Actions onClose={onClose} onOk={() => onSubmit(list)} okLabel="Pull Levers" />
    </>
  );
}

function GasValves({
  valves,
  onSubmit,
  onClose,
}: {
  valves: number[];
  onSubmit: (v: number[]) => void;
  onClose: () => void;
}) {
  const [v, setV] = useState(valves);
  return (
    <>
      <p>Balance the gas valves (1–3).</p>
      <div className="row">
        {v.map((n, i) => (
          <input
            key={i}
            type="number"
            min={0}
            max={3}
            value={n}
            onChange={(e) => {
              const next = [...v];
              next[i] = Math.max(0, Math.min(3, Number(e.target.value) || 0));
              setV(next);
            }}
          />
        ))}
      </div>
      <Actions onClose={onClose} onOk={() => onSubmit(v)} okLabel="Set Valves" />
    </>
  );
}

function Astrolabe({
  planet,
  degree,
  onSubmit,
  onClose,
}: {
  planet: string;
  degree: number;
  onSubmit: (p: string, d: number) => void;
  onClose: () => void;
}) {
  const [p, setP] = useState(planet);
  const [d, setD] = useState(degree);
  return (
    <>
      <p>Align the celestial dial.</p>
      <div className="row">
        <select value={p} onChange={(e) => setP(e.target.value)}>
          {["Mars", "Venus", "Saturn"].map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
        <select value={d} onChange={(e) => setD(Number(e.target.value))}>
          {Array.from({ length: 12 }, (_, i) => i * 30).map((x) => (
            <option key={x} value={x}>
              {x}°
            </option>
          ))}
        </select>
      </div>
      <Actions onClose={onClose} onOk={() => onSubmit(p, d)} okLabel="Lock Dial" />
    </>
  );
}

function Cipher({ onSubmit, onClose }: { onSubmit: (g: string) => void; onClose: () => void }) {
  const [g, setG] = useState("");
  return (
    <>
      <p>Enter the decoded word from the cipher wheel.</p>
      <input value={g} onChange={(e) => setG(e.target.value)} style={{ width: "100%" }} />
      <Actions onClose={onClose} onOk={() => onSubmit(g)} okLabel="Submit Word" />
    </>
  );
}

function Music({
  wantLen,
  notes: palette = ["C", "E", "G", "A"],
  onSubmit,
  onClose,
}: {
  wantLen: number;
  notes?: string[];
  onSubmit: (n: string[]) => void;
  onClose: () => void;
}) {
  const [notes, setNotes] = useState<string[]>([]);
  const add = (n: string) => {
    const next = [...notes, n].slice(0, wantLen);
    setNotes(next);
  };
  return (
    <>
      <p>Play the sequence ({notes.join("-") || "—"} / {wantLen}).</p>
      <div className="row">
        {palette.map((n) => (
          <button key={n} type="button" className="bar-btn" onClick={() => add(n)}>
            {n}
          </button>
        ))}
        <button type="button" className="bar-btn" onClick={() => setNotes([])}>
          Clear
        </button>
      </div>
      <Actions onClose={onClose} onOk={() => onSubmit(notes)} okLabel="Play" />
    </>
  );
}

function CandleSeq({
  count,
  lit: initial,
  onSubmit,
  onClose,
}: {
  count: number;
  lit: number[];
  onSubmit: (lit: number[]) => void;
  onClose: () => void;
}) {
  const [lit, setLit] = useState<number[]>(initial);
  return (
    <>
      <p>Light the sconces in the tapestry order.</p>
      <div className="row">
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            type="button"
            className="bar-btn"
            style={{ outline: lit.includes(i) ? "2px solid #c9a227" : undefined }}
            onClick={() => {
              if (lit.includes(i)) return;
              setLit([...lit, i]);
            }}
          >
            Sconce {i + 1}
          </button>
        ))}
        <button type="button" className="bar-btn" onClick={() => setLit([])}>
          Reset
        </button>
      </div>
      <Actions onClose={onClose} onOk={() => onSubmit(lit)} okLabel="Confirm Order" />
    </>
  );
}

function GearNet({
  path: initial,
  onSubmit,
  onClose,
}: {
  path: number[];
  onSubmit: (path: number[]) => void;
  onClose: () => void;
}) {
  const [path, setPath] = useState(initial);
  return (
    <>
      <p>Rotate each gear (0–3 quarter-turns) to route boiler pressure.</p>
      <div className="row">
        {path.map((n, i) => (
          <input
            key={i}
            type="number"
            min={0}
            max={3}
            value={n}
            onChange={(e) => {
              const next = [...path];
              next[i] = Math.max(0, Math.min(3, Number(e.target.value) || 0));
              setPath(next);
            }}
          />
        ))}
      </div>
      <Actions onClose={onClose} onOk={() => onSubmit(path)} okLabel="Engage Gears" />
    </>
  );
}

function PortraitDial({
  facing: initial,
  onSubmit,
  onClose,
}: {
  facing: number;
  onSubmit: (f: number) => void;
  onClose: () => void;
}) {
  const [facing, setFacing] = useState(initial);
  const dirs = ["North (hearth)", "East (bay)", "South (exit)", "West (shelves)"];
  return (
    <>
      <p>Turn every painted gaze toward one landmark.</p>
      <select value={facing} onChange={(e) => setFacing(Number(e.target.value))} style={{ width: "100%" }}>
        {dirs.map((d, i) => (
          <option key={d} value={i}>
            {d}
          </option>
        ))}
      </select>
      <Actions onClose={onClose} onOk={() => onSubmit(facing)} okLabel="Lock Gazes" />
    </>
  );
}

function ColorMix({
  selected: initial,
  onSubmit,
  onClose,
}: {
  selected: string[];
  onSubmit: (c: string[]) => void;
  onClose: () => void;
}) {
  const [colors, setColors] = useState<string[]>(initial);
  const palette = ["crimson", "viridian", "amber"];
  return (
    <>
      <p>Pour reagents in distillation order ({colors.join(" → ") || "—"}).</p>
      <div className="row">
        {palette.map((c) => (
          <button
            key={c}
            type="button"
            className="bar-btn"
            onClick={() => setColors((s) => [...s, c].slice(0, 3))}
          >
            {c}
          </button>
        ))}
        <button type="button" className="bar-btn" onClick={() => setColors([])}>
          Clear
        </button>
      </div>
      <Actions onClose={onClose} onOk={() => onSubmit(colors)} okLabel="Distill" />
    </>
  );
}

function Balance({
  target,
  onSubmit,
  onClose,
}: {
  target: number;
  onSubmit: (w: number[]) => void;
  onClose: () => void;
}) {
  const [sel, setSel] = useState<number[]>([]);
  const toggle = (w: number) =>
    setSel((s) => (s.includes(w) ? s.filter((x) => x !== w) : [...s, w]));
  return (
    <>
      <p>Place weights to total {target}. Selected: {sel.reduce((a, b) => a + b, 0)}</p>
      <div className="row">
        {[1, 2, 3, 5].map((w) => (
          <button
            key={w}
            type="button"
            className="bar-btn"
            style={{ outline: sel.includes(w) ? "2px solid #c9a227" : undefined }}
            onClick={() => toggle(w)}
          >
            {w}
          </button>
        ))}
      </div>
      <Actions onClose={onClose} onOk={() => onSubmit(sel)} okLabel="Weigh" />
    </>
  );
}

function Periscope({
  onHold,
  onCode,
  onClose,
}: {
  onHold: () => void;
  onCode: (c: string) => void;
  onClose: () => void;
}) {
  const [code, setCode] = useState("");
  return (
    <>
      <p>Co-Op: one player holds the periscope; the other enters the cipher.</p>
      <div className="row">
        <button type="button" className="bar-btn" onClick={onHold}>
          Hold Periscope
        </button>
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Cipher" />
      </div>
      <Actions onClose={onClose} onOk={() => onCode(code)} okLabel="Submit Cipher" />
    </>
  );
}

function Actions({
  onClose,
  onOk,
  okLabel,
}: {
  onClose: () => void;
  onOk: () => void;
  okLabel: string;
}) {
  return (
    <div className="actions">
      <button type="button" className="bar-btn" onClick={onClose}>
        Cancel
      </button>
      <button type="button" className="bar-btn" onClick={onOk}>
        {okLabel}
      </button>
    </div>
  );
}
