import assert from "node:assert";
import { framesBetween, KEEP_SECONDS, MAX_FRAMES, REPLAY_LEAD_S } from "../src/hooks/useFrameBuffer.js";
import { durationOf, indexAt, advance, mistakePos, mistakeIndex, poseAt, SPEEDS, DEFAULT_SPEED, MAX_BLEND_GAP_S } from "../src/replayPlayback.js";

const frames = [10, 10.5, 11, 11.5, 12].map((t) => ({ t, lm: [[0.5, 0.5]], vis: [1] }));
assert.equal(durationOf(frames), 2);
assert.equal(durationOf([]), 0);
assert.equal(indexAt(frames, 0), 0);
assert.equal(indexAt(frames, 0.99), 1);
assert.equal(indexAt(frames, 1), 2);
assert.equal(indexAt(frames, 99), 4);
assert.equal(indexAt([], 1), -1);

// Slower speed moves the playhead less for the same real time.
const slow = advance(0, 100, 0.25, 2), normal = advance(0, 100, 1, 2);
assert.equal(slow.pos, 0.025); assert.ok(!slow.done);
assert.equal(normal.pos, 0.1);
assert.deepEqual(advance(1.95, 100, 1, 2), { pos: 2, done: true });
assert.ok(SPEEDS.some((s) => s.value === DEFAULT_SPEED));
assert.ok(SPEEDS.every((s, i) => i === 0 || s.value > SPEEDS[i - 1].value));

assert.equal(mistakePos(frames, { t: 11 }), 1);
assert.equal(mistakePos(frames, null), null);
assert.equal(mistakePos(frames, { t: 5 }), null);
assert.equal(mistakePos(frames, { t: 11.1 }), 1);   // nearest picture, not the exact time
assert.equal(mistakeIndex(frames, { t: 11.2 }), 2);
assert.equal(mistakeIndex(frames, { t: 12.25 }), 4);
assert.equal(mistakeIndex(frames, { t: 12.5 }), -1);
// The ring is for exactly one picture.
const marked = frames.filter((_, i) => i === mistakeIndex(frames, { t: 11 }));
assert.equal(marked.length, 1);

// A backgrounded tab (huge step) does not jump to the end.
assert.ok(!advance(0, 30000, 1, 2).done);
assert.equal(advance(0, -50, 1, 2).pos, 0);
// A mistake early in a long attempt: the clip starts shortly before it and runs to the end.
const long = Array.from({ length: 300 }, (_, i) => ({ t: 100 + i / 15, b64: "x" }));   // 20 s at 15 per second
const clip = framesBetween(long, 100 + 3 - REPLAY_LEAD_S, Infinity);
assert.equal(clip[0].t, 101);
assert.equal(clip[clip.length - 1].t, long[299].t);
assert.ok(mistakeIndex(clip, { t: 103 }) >= 0);
assert.ok(MAX_FRAMES >= KEEP_SECONDS * 15);   // the buffer can hold what it promises
// Two speeds only, named for kids in the UI: Slow and Play.
assert.deepEqual(SPEEDS.map((s) => s.label), ["SLOW", "PLAY"]);

// Poses blend by time between samples; a long gap holds the earlier pose instead.
const pf = [{ t: 10, lm: [[0, 0]], vis: [1] }, { t: 10.2, lm: [[1, 0.5]], vis: [1] }, { t: 20, lm: [[9, 9]], vis: [1] }];
const mid = poseAt(pf, 0.1).lm[0];
assert.ok(Math.abs(mid[0] - 0.5) < 1e-9 && Math.abs(mid[1] - 0.25) < 1e-9);
assert.deepEqual(poseAt(pf, 0).lm, [[0, 0]]);
assert.deepEqual(poseAt(pf, 5).lm, [[1, 0.5]]);   // 9 s gap to the next sample: hold
assert.ok(9 > MAX_BLEND_GAP_S);
assert.equal(poseAt([], 1), null);
console.log("replay ok");
