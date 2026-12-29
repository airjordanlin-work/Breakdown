import { useCallback, useEffect, useMemo, useState } from "react";
import Wordmark from "../components/Wordmark";
import FreezeHero from "../components/FreezeHero";
import Tutorial, { tutorialSeen } from "../components/Tutorial";
import "../styles/move-library.css";
import { apiFetch } from "../api";

const TIERS = ["Beginner", "Intermediate", "Advanced"];
// Kid-friendly names for the three levels. Only the chip text changes; the data keeps its names.
const LEVEL_NAMES = { Beginner: "Starter", Intermediate: "Groover", Advanced: "Pro" };
// Stars show how hard a move is: one for Starter, two for Groover, three for Pro.
const STARS = { Beginner: 1, Intermediate: 2, Advanced: 3 };
const ICON = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round" };
// Small line icons for the move tiles. They are decoration; each move cycles through them.
const GLYPHS = [
  <svg key="bolt" viewBox="0 0 24 24" width="32" height="32" {...ICON}><path d="M13 3 6 13.5h5L10 21l8-11h-5.5z" /></svg>,
  <svg key="swap" viewBox="0 0 24 24" width="32" height="32" {...ICON}><path d="M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4" /></svg>,
  <svg key="turn" viewBox="0 0 24 24" width="32" height="32" {...ICON}><path d="M20 12a8 8 0 1 1-2.6-5.9M20 4v5h-5" /></svg>,
];

export default function MoveLibrary({ onStart }) {
  const [moves, setMoves] = useState(null);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [starting, setStarting] = useState(false);
  const [screen, setScreen] = useState("intro");          // "intro" (start) or "pick"
  const [level, setLevel] = useState("Beginner");
  const [tutorial, setTutorial] = useState(() => !tutorialSeen());

  const load = useCallback(() => {
    setError(null);
    apiFetch(`/moves`)
      .then((r) => r.json())
      .then((d) => {
        setMoves(d.moves);
        if (d.moves.length) {
          setSelectedId((id) => id ?? d.moves[0].id);
          setLevel((l) => (d.moves.some((m) => m.difficulty === l) ? l : d.moves[0].difficulty));
        }
      })
      .catch(() => setError("Can't reach the coaching server. Start the backend, then try again."));
  }, []);
  useEffect(load, [load]);

  // Tier order drives both the list and arrow-key navigation.
  const ordered = useMemo(() => {
    if (!moves) return [];
    return TIERS.flatMap((t) => moves.filter((m) => m.difficulty === t))
      .concat(moves.filter((m) => !TIERS.includes(m.difficulty)));
  }, [moves]);

  const move = ordered.find((m) => m.id === selectedId);

  const start = useCallback(async () => {
    if (!move || starting) return;
    setStarting(true);
    try { await onStart({ move_id: move.id }, move.display_name); }
    catch { setError("Couldn't start the session. Check that the backend is running."); setStarting(false); }
  }, [move, starting, onStart]);

  // Arrow keys move the highlight; scroll it into view after React has drawn it.
  const keepInView = () => setTimeout(() => document.querySelector(".move-item.selected")?.scrollIntoView({ block: "nearest" }), 0);
  useEffect(() => {
    const onKey = (e) => {
      const list = ordered.filter((m) => m.difficulty === level);
      if (screen !== "pick" || !list.length || e.target.closest?.("input, textarea")) return;
      const i = Math.max(0, list.findIndex((m) => m.id === selectedId));
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        setSelectedId(list[(i + 1) % list.length].id);
        keepInView();
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        setSelectedId(list[(i - 1 + list.length) % list.length].id);
        keepInView();
      } else if (e.key === "Enter" && e.target === document.body) {
        start();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ordered, selectedId, start, screen, level]);

  if (error && !moves) {
    return (
      <main className="library library--empty">
        <p>{error}</p>
        <button type="button" className="btn small" onClick={load}>Try again</button>
      </main>
    );
  }
  if (!moves) return <main className="library library--empty"><p>Loading moves</p></main>;
  if (!moves.length) {
    return (
      <main className="library library--empty">
        <p>No moves yet. Add a reference move to backend/reference_moves, then reload.</p>
      </main>
    );
  }

  const levelMoves = ordered.filter((m) => m.difficulty === level);
  const chosen = move && move.difficulty === level ? move : null;

  const pickLevel = (t) => {
    setLevel(t);
    const first = ordered.find((m) => m.difficulty === t);
    if (first && (!move || move.difficulty !== t)) setSelectedId(first.id);
  };

  if (screen === "intro") {
    return (
      <main className="library intro">
        <header className="intro-head">
          <p className="eyebrow">✦ &nbsp; The dance club &nbsp; ✦</p>
          <Wordmark size={64} className="intro-logo" />
          <p className="intro-tag">Your pocket dance coach</p>
        </header>
        <div className="hero-card"><FreezeHero /></div>
        <div className="intro-actions">
          <button type="button" className="btn" onClick={() => setScreen("pick")}>Let's go <span aria-hidden="true">→</span></button>
          <p className="fine">We'll ask to use your camera and mic.</p>
          <button type="button" className="how-link" onClick={() => setTutorial(true)}>How it works</button>
        </div>
        {tutorial && <Tutorial onDone={() => setTutorial(false)} />}
      </main>
    );
  }

  return (
    <main className="library pick">
      <header className="pick-head">
        <div className="pick-nav">
          <button type="button" className="back-btn" aria-label="Back" onClick={() => setScreen("intro")}>‹</button>
          <span className="eyebrow">The dance club ✦</span>
        </div>
        <h1 className="pick-title">Pick a move</h1>
        <p className="pick-sub">Find one you want to try.</p>
      </header>

      <section className="pick-body">
        <h2 className="pick-label" id="level-label">Choose a level</h2>
        <div className="levels" role="group" aria-labelledby="level-label">
          {TIERS.map((t) => (
            <button key={t} type="button" className="level-btn" aria-pressed={level === t} onClick={() => pickLevel(t)}>
              {LEVEL_NAMES[t]}
            </button>
          ))}
        </div>

        <h2 className="pick-label">{LEVEL_NAMES[level]} moves</h2>
        {levelMoves.length === 0 && <p className="fine">No {LEVEL_NAMES[level]} moves yet. Try another level.</p>}
        <nav className="move-list" aria-label="Moves">
          {levelMoves.map((m, i) => {
            const on = m.id === selectedId;
            return (
              <button key={m.id} type="button" className={on ? "move-item selected" : "move-item"}
                aria-pressed={on} onClick={() => setSelectedId(m.id)} onDoubleClick={start}>
                <span className="move-tile" data-tone={i % 3} aria-hidden="true">{GLYPHS[i % GLYPHS.length]}</span>
                <span className="move-text">
                  <span className="move-name">{m.display_name}</span>
                  {m.description && <span className="move-desc">{m.description}</span>}
                  <span className="move-stars" role="img" aria-label={`Difficulty ${STARS[m.difficulty] ?? 1} of 3`}>
                    {"★".repeat(STARS[m.difficulty] ?? 1)}{"☆".repeat(3 - (STARS[m.difficulty] ?? 1))}
                  </span>
                </span>
                <span className="move-check" aria-hidden="true">{on ? "✓" : ""}</span>
              </button>
            );
          })}
        </nav>
      </section>

      <div className="start-bar">
        <button type="button" className="btn" aria-label="Start practice" onClick={start} disabled={!chosen || starting}>
          {starting ? "Starting" : <>Start <span aria-hidden="true">→</span></>}
        </button>
        <p className="fine">{chosen ? `Ready to try ${chosen.display_name}?` : "Pick a move to start."}</p>
      </div>
    </main>
  );
}
