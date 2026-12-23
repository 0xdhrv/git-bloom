import { test } from "node:test";
import assert from "node:assert/strict";
import { fromDates, readLog } from "../dist/timeline.js";

test("chunked logs keep split timestamps and count distinct UTC days", async () => {
  const file = new Blob([" ".repeat(512 * 1024 - 3), "172800\r\n0 1\n86400"]);
  const progress = [];
  const dates = await readLog(file, (n) => progress.push(n));
  assert.deepEqual(progress, [99, 100]);
  const timeline = fromDates(dates, "History");
  assert.deepEqual(timeline.frames.at(-1), [172800, 4, 3]);
  assert.deepEqual(timeline.frames[0], [0, 1, 1]);
});

test("large logs sample geometry while preserving totals", async () => {
  const dates = await readLog(
    new Blob(["1700000000\n".repeat(100000)]),
    () => {},
  );
  const timeline = fromDates(dates, "History");
  assert.deepEqual(timeline.frames.at(-1), [1700000000, 100000, 1]);
  assert.ok(timeline.branches.length <= 4800);
});

test("empty and invalid timestamps are rejected", async () => {
  for (const input of ["", "  ", "1 2x", "123456789012"])
    await assert.rejects(
      readLog(new Blob([input]), () => {}),
      /Unix timestamps/,
    );
});

test("timestamp sampling keeps density and both endpoints across thresholds", () => {
  for (const n of [1, 4799, 4800, 4801, 9600, 9601]) {
    const { branches, frames } = fromDates(new Float64Array(n), "History");
    assert.equal(branches.length, Math.min(n, 4800));
    assert.equal(branches[0][0], 1);
    assert.equal(branches.at(-1)[0], n);
    assert.equal(frames.at(-1)[1], n);
    for (let i = 1; i < branches.length; i++) {
      const gap = branches[i][0] - branches[i - 1][0];
      const step = (n - 1) / (branches.length - 1);
      assert.ok(gap === Math.floor(step) || gap === Math.ceil(step));
    }
  }
});
