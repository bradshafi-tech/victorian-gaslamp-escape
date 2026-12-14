import "./estateMenu.css";
import { useEffect, useMemo, useState } from "react";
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

let guestSession=false;
type Page="Main menu"|"Character"|"Difficulty"|"Maps"|"Multiplayer"|"Account";
function Dial(){
  return <svg className="estate-dial" viewBox="-200 -200 400 400" aria-hidden="true" fill="none" stroke="currentColor">
    {[154,174,179,194].map(r=><circle key={r} r={r} strokeWidth={r===174?1.3:.55}/>)}
    {Array.from({length:120},(_,i)=><path key={i} transform={"rotate("+i*3+")"} d={i%10===0?"M0 -173V-155l4 -6 -4 -6 -4 6 4 6":i%5===0?"M0 -173V-162":"M0 -173V-169"}/>)}
    {["XII","III","VI","IX"].map((v,i)=><text key={v} transform={"rotate("+i*90+")"} y="-182" textAnchor="middle" fill="currentColor" stroke="none" fontSize="11">{v}</text>)}
  </svg>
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
  const saveCharacter = useGame((s) => s.saveCharacter);
  const createCharacter = useGame((s) => s.createCharacter);
  const loadCharacter = useGame((s) => s.loadCharacter);
  const removeCharacter = useGame((s) => s.removeCharacter);
  const listCharacters = useGame((s) => s.listCharacters);
  const [code, setCode] = useState("");
  const [theme, setTheme] = useState<RoomTheme | "random">("random");
  const [hiscoresOpen, setHiscoresOpen] = useState(false);
  const [authUser, setAuthUser] = useState("");
  const [authPass, setAuthPass] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [charNote, setCharNote] = useState<string | null>(null);
  const [rosterTick, setRosterTick] = useState(0);
  const savedDetectives = useMemo(() => listCharacters(), [rosterTick, listCharacters, appearance]);

  const roomTheme = theme === "random" ? undefined : theme;
  const activeSeedKey =
    state?.layout != null
      ? makeSeedKey(state.layout.seed, state.layout.difficulty, state.layout.theme)
      : undefined;

  const coatActive = nearestSwatch(appearance.coat, COAT_SWATCHES);
  const hairActive = nearestSwatch(appearance.hair || "#3a2a1a", HAIR_SWATCHES);

  const [guest,enter]=useState(guestSession);
  const [page,go]=useState<Page>("Main menu");
  const home=()=>go("Main menu");
  useEffect(()=>{
    function back(e:KeyboardEvent){if(e.key==="Escape"&&!hiscoresOpen)home()}
    window.addEventListener("keydown",back);
    return ()=>window.removeEventListener("keydown",back);
  },[hiscoresOpen]);
  async function authenticate(signUp:boolean){
    if(authBusy)return;
    setAuthBusy(true);setAuthError(null);
    try{await (signUp?register:login)(authUser,authPass);setAuthPass("");home()}
    catch(e){setAuthError(e instanceof Error?e.message:"Unable to sign in")}
    finally{setAuthBusy(false)}
  }
  const title=<h1><small>Victorian</small>Gaslamp<span>Escape</span></h1>;
  if(!account&&!guest)return <div className="estate entry">
    <Dial/>
    <form onSubmit={e=>{e.preventDefault();void authenticate(false)}}>
      {title}
      <input aria-label="Username" autoComplete="username" placeholder="Username" maxLength={16} value={authUser} onChange={e=>setAuthUser(e.target.value)}/>
      <input aria-label="Password" autoComplete="current-password" placeholder="Password" type="password" value={authPass} onChange={e=>setAuthPass(e.target.value)}/>
      {authError&&<small role="alert">{authError}</small>}
      <div className="pair"><button className="gold" disabled={authBusy}>Sign in</button>
      <button type="button" disabled={authBusy} onClick={()=>void authenticate(true)}>Register</button></div>
      <small>Accounts save in this browser when the online ledger is offline.</small>
      <button type="button" disabled={authBusy} onClick={()=>{guestSession=true;enter(true);setAuthPass("");setAuthError(null)}}>Continue as guest  ›</button>
    </form>
  </div>;
  const level=DIFFICULTY_CARDS.find(d=>d.id===difficulty)?.title;
  const map=THEME_PILLS.find(t=>t.id===theme)?.label;
  return (<div className="estate">
    <header>{title}<div className="record"><small>Selected mystery</small>{map}<br/>{level}</div></header>
    <div className="figure"><Dial/><CharacterPreview appearance={appearance}/>
      <div className="signature">{account?.username||appearance.name||"Guest detective"}<small>◆ {lanternMarks} Lantern Marks</small></div>
    </div>
    <section className="folio" aria-label={page} key={page}>
      <h2>{page}</h2>
      {page==="Main menu"?<>
        {state&&<button className="gold" onClick={()=>setLobbyOpen(false)}>Resume</button>}
        <button className={state?"":"gold"} onClick={()=>startSolo(roomTheme)}>Play solo</button>
        {(["Character","Difficulty","Maps","Multiplayer"] as const).map(item=>
          <button className="choice" key={item} onClick={()=>go(item)}>{item}<span>{item==="Maps"?map:item==="Difficulty"?level:""}  ›</span></button>)}
        <button onClick={()=>setHiscoresOpen(true)}>World highscores</button>
        <button className="quiet" onClick={()=>go("Account")}>{account?"Account":"Guest"} · Options</button>
      </>:<>
        {page==="Character"&&<>
          <div className="nameplate">
              <label htmlFor="display-name">Calling Card</label>
              <input
                id="display-name"
                className="nameplate-input"
                value={appearance.name}
                maxLength={16}
                onChange={(e) => setAppearance({ name: e.target.value.slice(0, 16) })}
                placeholder="Enter your name..."
              />
            </div>

          <div className="wardrobe-block">
              <h3>Detective</h3>
              <div className="pill-row" role="group" aria-label="Body">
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
              <div className="swatch-row" role="group" aria-label="Coat colour">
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
              <div className="swatch-row" role="group" aria-label="Hair colour">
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

            <div className="pair">
              <button
                type="button"
                className="gold"
                onClick={() => {
                  const saved = saveCharacter();
                  setCharNote(`Saved “${saved.name || "unnamed"}” to this browser`);
                  setRosterTick((n) => n + 1);
                }}
              >
                Save detective
              </button>
              <button
                type="button"
                onClick={() => {
                  createCharacter();
                  setCharNote("New detective ready — name them and dress the wardrobe");
                  setRosterTick((n) => n + 1);
                }}
              >
                Create new
              </button>
            </div>
            {charNote && <small role="status">{charNote}</small>}
            {savedDetectives.length > 0 && (
              <div className="wardrobe-block">
                <h3>Saved detectives</h3>
                <div className="atlas saved-detectives">
                  {savedDetectives.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={c.name === appearance.name && c.coat === appearance.coat && c.body === appearance.body}
                      onClick={() => {
                        loadCharacter(c.id);
                        setCharNote(`Loaded “${c.name || "unnamed"}”`);
                        setRosterTick((n) => n + 1);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        if (window.confirm(`Retire “${c.name || "unnamed"}” from this browser?`)) {
                          removeCharacter(c.id);
                          setCharNote("Detective retired");
                          setRosterTick((n) => n + 1);
                        }
                      }}
                      title="Click to load · right-click to retire"
                    >
                      {c.name || "Unnamed"}
                      <small>{c.body === "female" ? "Lady" : "Gentleman"}</small>
                    </button>
                  ))}
                </div>
              </div>
            )}
        </>}
        {page==="Difficulty"&&DIFFICULTY_CARDS.map(d=><button key={d.id} aria-pressed={difficulty===d.id} onClick={()=>{setDifficulty(d.id);home()}}>{d.stars} {d.title}<small>{d.blurb}</small></button>)}
        {page==="Maps"&&<div className="atlas">{THEME_PILLS.map(t=><button key={t.id} aria-pressed={theme===t.id} onClick={()=>{setTheme(t.id);home()}}>{t.label}</button>)}</div>}
        {page==="Multiplayer"&&<><div className="coop-bar-label">Multiplayer Expedition (2–6 Players)</div>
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
            </div></>}
        {page==="Account"&&<>
          <p>{account?.username||"Guest"} · {lanternMarks} marks<br/>Hints cost {HINT_COST} marks and 30s<br/>Superior streak {superiorStreak}</p>
          <button onClick={()=>{guestSession=false;enter(false);home();if(account)logout()}}>{account?"Sign out":"Sign in or register"}</button>
          <button onClick={()=>startTestKitchen()}>QA test kitchen</button>
        </>}
        <button className="quiet" onClick={home}>‹ Back</button>
      </>}
    </section>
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
