import assert from "node:assert";
import { durationOf, indexAt, advance, mistakePos, showRing, SPEEDS, DEFAULT_SPEED } from "../src/replayPlayback.js";

const frames = [10, 10.5, 11, 11.5, 12].map((t) => ({ t, b64: "x" }));
assert.equal(durationOf(frames), 2);
assert.equal(durationOf([]), 0);
assert.equal(indexAt(frames, 0), 0);
assert.equal(indexAt(frames, 0.99), 1);
assert.equal(indexAt(frames, 1), 2);
assert.equal(indexAt(frames, 99), 4);
assert.equal(indexAt([], 1), -1);

// Slower speed moves the playhead less for the same real time.
const slow = advance(0, 1000, 0.25, 2), normal = advance(0, 1000, 1, 2);
assert.equal(slow.pos, 0.25); assert.ok(!slow.done);
assert.equal(normal.pos, 1);
assert.deepEqual(advance(1.9, 1000, 1, 2), { pos: 2, done: true });
assert.ok(SPEEDS.some((s) => s.value === DEFAULT_SPEED));
assert.ok(SPEEDS.every((s, i) => i === 0 || s.value > SPEEDS[i - 1].value));

assert.equal(mistakePos(frames, { t: 11 }), 1);
assert.equal(mistakePos(frames, null), null);
assert.equal(mistakePos(frames, { t: 5 }), null);
assert.equal(showRing({ t: 11 }, frames[2]), true);
assert.equal(showRing({ t: 11 }, frames[0]), false);
assert.equal(showRing(null, frames[2]), false);

console.log("replay ok");
