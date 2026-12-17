import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  writeFileSync,
  mkdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { history } from "../cli/history.js";
test("merged additions, removed paths, extension mode and safe static output", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "git bloom "));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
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
        ...args,
      ],
      { cwd, stdio: "pipe" },
    );
  git("init", "-b", "main");
  function add(path) {
    writeFileSync(join(cwd, path), "{}");
    git("add", "--", path);
    git("commit", "-m", "private subject");
  }
  add("secret name");
  git("switch", "-c", "feature");
  mkdirSync(join(cwd, "extensions/example"), { recursive: true });
  add("extensions/example/package.json");
  git("switch", "main");
  add("other");
  git("merge", "--no-ff", "feature", "-m", "merge");
  git("rm", "secret name");
  git("commit", "-m", "remove");
  const data = history(cwd, "HEAD", "files");
  assert.equal(data.total, 5);
  assert.equal(data.items, 2);
  assert.equal(data.branches[0][1], 5);
  assert.equal(history(cwd, "HEAD", "extensions").items, 1);
  assert.equal(history(cwd, "HEAD~2", "files").total, 2);
  const out = join(cwd, "out");
  const run = (theme = "loops") =>
    execFileSync(
      process.execPath,
      [
        "cli/run.js",
        cwd,
        "-o",
        out,
        "--title",
        "<x>",
        "--theme",
        theme,
        "--json",
      ],
      { stdio: "pipe" },
    );
  assert.throws(() => run("bad"), /Unknown theme/);
  assert.equal(JSON.parse(run()).items, 2);
  assert.match(
    readFileSync(join(out, "index.html"), "utf8"),
    /default-value="loops">/,
  );
  for (const name of [
    "OpenMono-Regular.woff2",
    "OpenMono-OFL.txt",
    "themes.js",
    "movie.js",
    "segments.css",
    "theme.css",
    "logo.svg",
    "fractals.js",
    "rhythm.js",
    "score.js",
    "Inter.woff2",
    "Inter-OFL.txt",
  ])
    assert.deepEqual(
      readFileSync(join(out, name)),
      readFileSync(join("dist", name)),
    );
  assert.throws(run, /EEXIST/);
  assert.match(readFileSync(join(out, "index.html"), "utf8"), /&lt;x&gt;/);
  const payload = readFileSync(join(out, "history.json"), "utf8");
  assert.doesNotMatch(payload, /secret name|private subject/);
  assert.equal(JSON.parse(payload).seed, data.seed);
  assert.ok(Number.isInteger(data.seed));
});

test("MP4 refuses overwrites before launching Chrome", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "bloom-video-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const file = join(dir, "existing.mp4");
  writeFileSync(file, "original");
  assert.throws(
    () =>
      execFileSync(process.execPath, ["cli/run.js", "--mp4", file], {
        stdio: "pipe",
      }),
    /already exists/,
  );
  assert.equal(readFileSync(file, "utf8"), "original");
});
