import { useCallback, useEffect, useMemo, useState } from "react";
import MovePreview from "../components/MovePreview";
import Wordmark from "../components/Wordmark";
import Tutorial, { tutorialSeen } from "../components/Tutorial";
import "../styles/move-library.css";
import { apiFetch } from "../api";

const TIERS = ["Beginner", "Intermediate", "Advanced"];
// Kid-friendly names for the three levels. Only the chip text changes; the data keeps its names.
const LEVEL_NAMES = { Beginner: "Starter", Intermediate: "Groover", Advanced: "Pro" };
export default function MoveLibrary({ onStart }) {
  const [moves, setMoves] = useState(null);
  const [error, setError] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [starting, setStarting] = useState(false);
  const [picking, setPicking] = useState(false);          // the list of other moves is open
  const [tutorial, setTutorial] = useState(() => !tutorialSeen());

  const load = useCallback(() => {
    setError(null);
    apiFetch(`/moves`)
      .then((r) => r.json())
      .then((d) => {
        setMoves(d.moves);
        if (d.moves.length) setSelectedId((id) => id ?? d.moves[0].id);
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
      if (!ordered.length || e.target.closest?.("input, textarea")) return;
      const i = ordered.findIndex((m) => m.id === selectedId);
      if (e.key === "ArrowDown" || e.key === "ArrowRight") {
        e.preventDefault();
        setSelectedId(ordered[(i + 1) % ordered.length].id);
        keepInView();
      } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
        e.preventDefault();
        setSelectedId(ordered[(i - 1 + ordered.length) % ordered.length].id);
        keepInView();
      } else if (e.key === "Enter" && e.target === document.body) {
        start();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ordered, selectedId, start]);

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

  return (
    <main className="library">
      <header className="hero">
        <Wordmark size={54} className="hero-logo" />
        <p className="hero-tag">Your pocket dance coach. Prop up your phone and move!</p>
      </header>

      {move && (
        <section className="move-card" data-tier={move.difficulty}>
          <div className="move-card-art" aria-hidden="true">
            <MovePreview moveId={move.id} title={move.display_name} bare />
          </div>
          <div className="move-card-text">
            <span className="level-chip" data-tier={move.difficulty}>{LEVEL_NAMES[move.difficulty] || move.difficulty}</span>
            <h2 className="move-card-name">{move.display_name}</h2>
            {move.description && <p className="move-desc">{move.description}</p>}
          </div>
        </section>
      )}

      {ordered.length > 1 && (
        <button type="button" className="change-move" aria-expanded={picking} onClick={() => setPicking((p) => !p)}>
          {picking ? "Hide moves" : "Pick another move"}
        </button>
      )}
      {picking && (
        <nav className="move-list" aria-label="Moves">
          {ordered.map((m) => (
            <button key={m.id} type="button"
              className={m.id === selectedId ? "move-item selected" : "move-item"}
              aria-current={m.id === selectedId}
              onClick={() => { setSelectedId(m.id); setPicking(false); }}
              onDoubleClick={start}>
              <span className="move-name">{m.display_name}</span>
              <span className="level-chip" data-tier={m.difficulty}>{LEVEL_NAMES[m.difficulty] || m.difficulty}</span>
            </button>
          ))}
        </nav>
      )}

      <div className="start-bar">
        <button type="button" className="btn big" onClick={start} disabled={!move || starting}>
          {starting ? "Starting" : "Start practice"}
        </button>
        <button type="button" className="how-link" onClick={() => setTutorial(true)}>How it works</button>
      </div>

      {tutorial && <Tutorial onDone={() => setTutorial(false)} />}
    </main>
  );
}
