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
