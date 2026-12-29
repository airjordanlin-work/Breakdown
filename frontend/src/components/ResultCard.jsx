import Confetti from "./Confetti";

const sentence = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// What the coach found in the attempt you just finished: how many reps were
// clean, what landed every rep, and the one thing to fix with where in the
// move it went wrong. Built by the backend from the scorer's results.
export default function ResultCard({ summary, onClose, onReplay, big = false }) {
  if (!summary) return null;
  const { move, reps, clean_reps: clean, went_well: wentWell = [], best_streak: best, fix } = summary;

  const allClean = reps > 0 && clean === reps;

  const badge = allClean ? "✦  All clean!" : clean > 0 ? "✦  Nice work" : "✦  Keep going";

  return (
    <div role="dialog" aria-label="Result of your last attempt" className={`result ${big ? "result--big" : ""}`}>
      {allClean && !big && <Confetti />}
      <div className="result-inner">
        <header className="result-head">
          <p className="eyebrow">✦ &nbsp; Move complete &nbsp; ✦</p>
          <h2 className="result-move">{sentence(String(move || ""))}</h2>
          <span className="badge">{badge}</span>
        </header>

        <div className="result-stats">
          <div className="stat-tile lime">
            <span className="stat-label">Clean reps</span>
            <b>{clean}</b>
            <span className="stat-of">of {reps}</span>
            <i className="stat-mark" aria-hidden="true">✓</i>
          </div>
          {best > 0 && (
            <div className="stat-tile lav">
              <span className="stat-label">Best streak</span>
              <b>{best}</b>
              <span className="stat-of">in a row</span>
              <i className="stat-mark" aria-hidden="true">★</i>
            </div>
          )}
        </div>

        {wentWell.length > 0 && (
          <div className="tip result-good">
            <small>Went well</small>
            <p>{sentence(wentWell.join(", "))}</p>
          </div>
        )}

        <div className="tip result-fix">
          <small>{fix ? "Try this next" : "Nailed it"}</small>
          {fix ? (
            <>
              <p>{sentence(fix.say || `${fix.fix} ${fix.joint}`)}</p>
              {fix.checkpoint && (
                <span className="result-where">Off at checkpoint {fix.checkpoint} of {fix.of}</span>
              )}
            </>
          ) : (
            <p>All joints on point!</p>
          )}
        </div>
      </div>

      <div className="result-actions">
        {onReplay && <button type="button" className="btn" onClick={onReplay}><span aria-hidden="true">▶</span> Watch replay</button>}
        {onClose && <button type="button" className="btn sec" onClick={onClose}>Go again</button>}
      </div>
    </div>
  );
}
