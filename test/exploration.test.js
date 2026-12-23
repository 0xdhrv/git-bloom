import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { history } from "../cli/history.js";
import { createScene } from "../cli/terminal.js";
import {
  dateRange,
  milestones,
  currentMilestone,
} from "../dist/history-options.js";
import { fromDates } from "../dist/timeline.js";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "bloom-explore-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let date;
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.org",
        "-c",
        "commit.gpgSign=false",
        "-c",
        "tag.gpgSign=false",
        ...args,
      ],
      {
        cwd: dir,
        stdio: "pipe",
        env: {
          ...process.env,
          GIT_COMMITTER_DATE: date,
          GIT_AUTHOR_DATE: date,
        },
      },
    );
  function commit(time, path, value) {
    date = time + "Z";
    if (value === null) rmSync(join(dir, path));
    else writeFileSync(join(dir, path), value);
    git("add", "-A");
    git("commit", "-m", "private subject");
  }
  git("init", "-b", "main");
  mkdirSync(join(dir, "src"));
  commit("2024-02-27T23:59:59", "src/keep.js", "a");
  git("tag", "before");
  commit("2024-02-28T00:00:00", "src/old.js", "b");
  git("tag", "-a", "launch", "-m", "private notes");
  commit("2024-02-28T12:00:00", "src/test.lock", "c");
  commit("2024-02-29T00:00:00", "src/keep.js", "edited");
  commit("2024-02-29T23:59:59", "src/old.js", null);
  git("tag", "finish");
  commit("2024-03-01T00:00:00", "README", "d");
  return {
    dir,
    git,
    read: (options) => history(dir, "HEAD", "files", options),
  };
}

test("inclusive UTC days preserve existing files and remove expired lifetimes", async (t) => {
  const { read } = fixture(t);
  const data = await read({ since: "2024-02-29", until: "2024-02-29" });
  assert.equal(data.total, 2);
  assert.deepEqual(data.frames[0], [1709164800, 1, 3]);
  assert.deepEqual(data.frames.at(-1), [1709251199, 2, 2]);
  assert.deepEqual(
    data.branches.map((b) => b.slice(0, 2)),
    [
      [1, 3],
      [1, 2],
      [1, 3],
    ],
  );
  const final = await read({ since: "2024-03-01" });
  assert.equal(final.branches.length, 3);
  assert.equal(final.items, 3);
  await assert.rejects(read({ until: "2020-01-01" }), /No commits/);
});

test("relative dates use UTC and timestamp logs honor both endpoints", () => {
  const range = dateRange({ last: "2d" }, Date.parse("2024-02-29T22:00:00Z"));
  assert.deepEqual(range, { start: 1709078400, end: 1709251200 });
  const data = fromDates(
    new Float64Array([range.start - 1, range.start, range.end - 1, range.end]),
    "Test",
    1,
    { since: "2024-02-28", until: "2024-02-29" },
  );
  assert.deepEqual(data.frames.at(-1), [range.end - 1, 2, 2]);
  assert.throws(() => dateRange({ since: "2023-02-29" }), /valid UTC/);
  assert.throws(
    () => dateRange({ since: "2024-03-01", until: "2024-02-29" }),
    /before/,
  );
  for (const last of ["-1d", "0d", "1w"])
    assert.throws(() => dateRange({ last }), /--last/);
  assert.throws(() => dateRange({ last: "2d", since: "2024-01-01" }), /--last/);
  assert.throws(
    () => fromDates([0], "Test", 1, { since: "2000-01-01" }),
    /No commits/,
  );
});

test("path filters include edits, union repeated paths and subtract exclusions", async (t) => {
  const { read } = fixture(t);
  const options = {
    path: ["src", "README"],
    exclude: ["**/*.lock", "src/old.js"],
  };
  const data = await read(options);
  assert.equal(data.total, 3);
  assert.equal(data.items, 2);
  assert.equal((await read({ exclude: ["src"] })).total, 1);
  assert.equal(
    (await read({ ...options, since: "2024-02-29", until: "2024-02-29" }))
      .items,
    1,
  );
  await assert.rejects(read({ path: ["missing"] }), /No commits/);
  await assert.rejects(read({ exclude: ["../src"] }), /relative/);
});

test("tag and custom milestones follow inclusive revisions without leaking labels by default", async (t) => {
  const { dir, read } = fixture(t);
  const range = { from: "launch", to: "finish" };
  const data = await read({ ...range, milestones: "tags" });
  assert.equal(data.total, 4);
  assert.equal(data.items, 2);
  assert.deepEqual(data.milestones, [
    { frame: 0, label: "launch" },
    { frame: 1185, label: "finish" },
  ]);
  assert.doesNotMatch(
    JSON.stringify(await read(range)),
    /launch|private notes/,
  );
  assert.deepEqual((await read({ milestones: "none" })).milestones, []);
  const file = join(dir, "marks.json");
  writeFileSync(
    file,
    JSON.stringify([
      { ref: "finish", label: "Public beta" },
      { ref: "before", label: "Private" },
    ]),
  );
  assert.deepEqual((await read({ ...range, milestones: file })).milestones, [
    { frame: 1185, label: "Public beta" },
  ]);
  writeFileSync(file, JSON.stringify([{ ref: "finish", label: "bad\x1b" }]));
  await assert.rejects(read({ milestones: file }), /plain text/);
  await assert.rejects(read({ from: "finish", to: "launch" }), /reachable/);
});

test("automatic markers seek to the first matching frame and flag estimated counts", () => {
  const frames = fromDates(
    Array.from({ length: 200 }, (_, i) => i),
    "Test",
  ).frames;
  const marks = milestones(frames, 200);
  const { frame } = marks[1];
  assert.ok(frames[frame - 1][1] < 100 && frames[frame][1] >= 100);
  assert.equal(currentMilestone(marks, frame), "100 commits");
  assert.equal(currentMilestone(marks, frame + 60), "");
  assert.equal(milestones(frames, 2000)[2].label, "≈ 1,000 commits");
});

test("CLI carries speed, paths and milestones into a standalone site and terminal", async (t) => {
  const { dir, read } = fixture(t);
  const out = join(dir, "site");
  const run = (...args) =>
    execFileSync(process.execPath, ["cli/run.js", dir, "--out", out, ...args], {
      stdio: "pipe",
    });
  assert.throws(() => run("--speed", "3"), /--speed/);
  assert.throws(() => run("--ref", "main", "--to", "finish"), /--to/);
  run(
    "--speed",
    "0.5",
    "--milestones",
    "tags",
    "--path",
    "src",
    "--exclude",
    "**/*.lock",
    "--from",
    "launch",
    "--to",
    "finish",
  );
  const text = readFileSync(join(out, "history.json"), "utf8");
  assert.doesNotMatch(text, /private|keep.js|old.js|test.lock/);
  const data = JSON.parse(text);
  assert.equal(data.speed, 0.5);
  assert.deepEqual(data.frames.at(-1).slice(1), [3, 1]);
  assert.deepEqual(
    data.milestones.map((m) => m.label),
    ["launch", "finish"],
  );
  assert.ok(readFileSync(join(out, "history-options.js"), "utf8").length);
  const scene = createScene(
    await read({ from: "launch", milestones: "tags" }),
    { title: "Test" },
    "none",
  );
  const screen = Buffer.from(
    scene(80, 24, 0, "classic", false, true, 0, 2),
  ).toString();
  assert.match(screen, /launch/);
  assert.match(screen, /S 2×/);
});

test("the largest growth after the opening snapshot is marked, including same-frame labels", async (t) => {
  const { dir, git, read } = fixture(t);
  for (const name of ["a", "b", "c"]) writeFileSync(join(dir, name), name);
  git("add", "-A");
  git("commit", "-m", "bulk");
  const data = await read({});
  assert.deepEqual(data.milestones.at(-1), {
    frame: 1185,
    label: "+3 files · Latest commit",
  });
});
