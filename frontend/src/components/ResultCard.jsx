import Wordmark from "./Wordmark";
import Confetti from "./Confetti";

const sentence = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

// What the coach found in the attempt you just finished: how many reps were
// clean, what landed every rep, and the one thing to fix with where in the
// move it went wrong. Built by the backend from the scorer's results.
export default function ResultCard({ summary, onClose, onReplay, big = false }) {
  if (!summary) return null;
  const { move, reps, clean_reps: clean, went_well: wentWell = [], best_streak: best, fix } = summary;

  const allClean = reps > 0 && clean === reps;

  return (
    <div role="dialog" aria-label="Result of your last attempt" className={`result ${big ? "result--big" : ""}`}>
      {allClean && !big && <Confetti />}
      {allClean && <div className="sticker">All{" "}<br />clean!</div>}
      <div className="result-inner">
        <div className="result-head">
          <Wordmark size={big ? 40 : 28} />
          <h2 className="result-move">{sentence(String(move || ""))}</h2>
        </div>

        <div className="result-stats">
          <div className="stat-tile"><b>{clean} of {reps}</b><span>clean</span></div>
          {best > 0 && <div className="stat-tile"><b>{best}</b><span>best in a row</span></div>}
        </div>

        {wentWell.length > 0 && (
          <div className="bubble result-good">
            <small>Went well</small>
            {sentence(wentWell.join(", "))}
          </div>
        )}

        <div className="bubble yellow result-fix">
          <small>{fix ? "Fix this" : "Nailed it"}</small>
          {fix ? (
            <>
              {sentence(fix.say || `${fix.fix} ${fix.joint}`)}
              {fix.checkpoint && (
                <div className="result-where">Off at checkpoint {fix.checkpoint} of {fix.of}</div>
              )}
            </>
          ) : (
            "All joints on point!"
          )}
        </div>
      </div>

      <div className="result-actions">
        {onReplay && <button type="button" className="btn" onClick={onReplay}>Watch yourself</button>}
        {onClose && <button type="button" className="btn sec" onClick={onClose}>Try again</button>}
      </div>
    </div>
  );
}
