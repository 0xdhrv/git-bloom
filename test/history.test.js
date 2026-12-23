import { test } from "node:test";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdtempSync,
  writeFileSync,
  mkdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { history } from "../cli/history.js";
test("log.showRoot=false still counts files added in the root commit", async (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "bloom-root-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd, stdio: "pipe" });
  git("init");
  git("config", "log.showRoot", "false");
  mkdirSync(join(cwd, "extensions/demo"), { recursive: true });
  writeFileSync(join(cwd, "extensions/demo/package.json"), "{}");
  git("add", "extensions");
  git(
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.org",
    "commit",
    "--no-gpg-sign",
    "-m",
    "root",
  );
  for (const mode of ["files", "extensions"]) {
    const data = await history(cwd, "HEAD", mode);
    assert.equal(data.items, 1);
    assert.equal(data.branches[0][0], 1);
  }
});

test("merged additions, removed paths, extension mode and safe static output", async (t) => {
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
  const data = await history(cwd, "HEAD", "files");
  assert.equal(data.total, 5);
  assert.equal(data.items, 2);
  assert.equal(data.branches[0][1], 5);
  assert.equal((await history(cwd, "HEAD", "extensions")).items, 1);
  assert.equal((await history(cwd, "HEAD~2", "files")).total, 2);
  const scoped = await history(cwd, "HEAD", "files", { path: ["extensions"] });
  assert.equal(scoped.items, 1);
  assert.equal(scoped.total, 2);
  assert.equal(scoped.frames[0][2], 0);
  assert.equal(scoped.frames.at(-1)[2], 1);
  const manifests = await history(cwd, "HEAD", "extensions", {
    path: ["extensions/example"],
  });
  assert.equal(manifests.items, 1);
  const cast = join(cwd, "history.cast");
  const record = (...args) =>
    execFileSync(
      process.execPath,
      [
        resolve("cli/run.js"),
        ".",
        "--cast",
        cast,
        "--duration",
        "11",
        "--json",
        ...args,
      ],
      {
        cwd,
        encoding: "utf8",
        stdio: "pipe",
        env: { ...process.env, CHROME_PATH: "nonexistent" },
      },
    );
  assert.throws(() => record("--theme", "fern"), /Terminal themes/);
  assert.throws(() => record("--theme", "city", "--angle", "45"), /--angle/);
  assert.throws(() => record("--theme", "classic", "--angle", "90"), /--angle/);
  assert.throws(() => record("--serve"), /does not support/);
  assert.throws(() => record("--tui"), /Only --cast/);
  const summary = JSON.parse(record("--title", "Demo\x1b]0;injected\x07"));
  assert.equal(summary.total, 5);
  assert.equal(summary.items, 2);
  assert.equal(summary.cast, cast);
  assert.ok(!existsSync(join(cwd, "git-bloom-site")));
  const bytes = readFileSync(cast, "utf8");
  const [header, ...events] = bytes
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.equal(header.version, 2);
  assert.equal(header.width, 80);
  assert.equal(header.height, 24);
  assert.equal(header.duration, 11);
  assert.equal(events[0][0], 0);
  assert.equal(events.at(-1)[0], 11);
  assert.ok(
    events.every(
      ([time, kind], i) => kind === "o" && (!i || events[i - 1][0] < time),
    ),
  );
  const screen = events.map((e) => e[2]).join("");
  assert.match(screen, /Demo/);
  assert.match(screen, /[\u2801-\u28ff]/);
  assert.doesNotMatch(screen, /secret name|private subject|\x1b\]0;|\x07/);
  assert.throws(() => record(), /already exists/);
  assert.equal(readFileSync(cast, "utf8"), bytes);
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
    "sonnet.js",
    "wallpaper.js",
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

test("invalid wallpaper requests fail before opening Chrome", () => {
  for (const [args, message] of [
    [["--wallpaper", "test.png", "--size", "7680x4320"], /Invalid --size/],
    [["--wallpaper", "test.png", "--zoom", "300"], /for --zoom/],
    [["--wallpaper", "test.png", "--background", "red"], /for --background/],
    [["--wallpaper", "test.png", "--png", "still.png"], /Choose one/],
    [["--wallpaper", "live.mp4", "--size", "801x600"], /even dimensions/],
    [["--wallpaper", "live.mp4", "--sound", "sonnet"], /silent/],
    [["--wallpaper", "live.mp4", "--motion", "jump"], /--motion/],
    [["--wallpaper", "still.png", "--motion", "orbit"], /--motion/],
    [["--moment", "50"], /require --wallpaper/],
  ])
    assert.throws(
      () =>
        execFileSync(process.execPath, ["cli/run.js", ...args], {
          stdio: "pipe",
        }),
      message,
    );
});

test(
  "stream large logs through a small heap without losing split records",
  {
    skip: process.platform === "win32",
  },
  (t) => {
    const cwd = mkdtempSync(join(tmpdir(), "bloom-stream-"));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    // Emit over 40 MB of path changes without creating a large checkout.
    // Both logs span many pipe reads, including NULs and multibyte characters.
    writeFileSync(
      join(cwd, "git"),
      `#!/usr/bin/env node
    const args = process.argv;
    if (args.includes("rev-parse")) {
      console.log(args.includes("--is-shallow-repository") ? "false" : "HEAD");
    } else {
      const changes = args.includes("--name-status");
      const path = "@目录/" + "long/".repeat(410) + "file\\n ";
      for (let i = 1; i <= 20001; i++) {
        const sha = i.toString(16).padStart(40, "0");
        const row = changes
          ? "\\0@" + sha + "\\0\\0\\n" + (i % 2 ? "A" : "D") + "\\0" + path + "\\0"
          : i + " " + sha + " message\\n";
        process.stdout.write(row);
      }
    }
  `,
      { mode: 0o755 },
    );
    const output = execFileSync(
      process.execPath,
      [
        "--max-old-space-size=32",
        "--input-type=module",
        "-e",
        `import { history } from "./cli/history.js";
     const data = await history(".", "HEAD", "files");
     console.log(JSON.stringify([data.frames.at(-1), data.branches[0].slice(0, 2), data.branches.at(-1).slice(0, 2)]));`,
      ],
      {
        encoding: "utf8",
        env: { ...process.env, PATH: cwd + ":" + process.env.PATH },
      },
    );
    assert.deepEqual(JSON.parse(output), [
      [20001, 20001, 1],
      [1, 2],
      [20001, 20002],
    ]);
  },
);
