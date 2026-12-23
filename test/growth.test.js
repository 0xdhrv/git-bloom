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

test("Sonnet reprises its opening tonic after the dominant and follows repository activity", () => {
  const { frames, seed } = fromDates(
    Array.from({ length: 80 }, (_, i) => i * 86400),
    "test",
  );
  for (const duration of [11, 22, 44]) {
    const notes = compose(frames, seed, duration, "sonnet");
    assert.deepEqual(notes, compose(frames, seed, duration, "sonnet"));
    const bass = notes
      .filter((note) => note[6] === "cello")
      .map((note) => note[1]);
    assert.deepEqual(bass.slice(-2), [bass[0] - 5, bass[0]]);
    assert.equal(new Set(notes.map((note) => note[6])).size, 5);
    assert.ok(
      notes.every(
        ([time, pitch, level, length, pan, attack]) =>
          time >= 0 &&
          time < duration &&
          pitch > 0 &&
          pitch < 128 &&
          level > 0 &&
          length > attack &&
          Math.abs(pan) <= 1,
      ),
    );
    const melody = (score) =>
      score
        .filter((n) => n[6] === "flute" || n[6] === "violin")
        .map((n) => n[1]);
    assert.notDeepEqual(
      melody(notes),
      melody(compose(frames, seed + 1, duration, "sonnet")),
    );
    const quiet = frames.map(([date]) => [date, 1, 1]);
    assert.ok(notes.length > compose(quiet, seed, duration, "sonnet").length);
  }
});

test("file lifetimes never produce a 4,801st strand", () => {
  const events = Array.from({ length: 4801 }, (_, i) => ({
    start: i + 1,
    end: 4802,
    hash: [1, 2, 3, 4, 5, 6],
  }));
  const { branches } = layout(
    new Float64Array(4801),
    events,
    new Uint32Array(4802),
  );
  assert.equal(branches.length, 4800);
  assert.equal(branches[0][0], 1);
  assert.equal(branches.at(-1)[0], 4801);
  assert.equal(new Set(branches.map(([start]) => start)).size, 4800);
});
