import assert from "node:assert/strict";
import test from "node:test";
import { layout } from "../dist/layout.js";
import { fromDates } from "../dist/timeline.js";
import { activity } from "../dist/rhythm.js";
import { compose } from "../dist/score.js";

test("calendar gaps hold growth, clock skew cannot reverse it", () => {
  const { frames } = layout([0, 10, 9, 10000], [], [0, 1, 2, 3, 4]);
  assert.deepEqual(frames[600], [10, 3, 3]);
  assert.deepEqual(frames.at(-1), [10000, 4, 4]);
  assert.equal(activity(frames, 10)[6], 0);
  const simultaneous = fromDates([10, 10, 10], "test");
  assert.equal(simultaneous.frames[600][1], 2);
});

test("a score repeats for identical history and varies with commit information", () => {
  const dates = [1, 2, 3, 10000];
  const { frames, seed } = fromDates(dates, "test", 100);
  for (const duration of [11, 22, 44]) {
    const notes = compose(frames, seed, duration);
    assert.deepEqual(notes, compose(frames, seed, duration));
    assert.notDeepEqual(notes, compose(frames, seed + 1, duration));
    assert.ok(
      notes.every(([time, pitch]) => time < duration && Number.isFinite(pitch)),
    );
  }
});
