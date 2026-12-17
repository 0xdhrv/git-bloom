import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { createScene, views } from "../cli/terminal.js";

const data = {
  frames: [
    [1700000000, 1, 1],
    [1700000600, 2, 0],
  ],
  branches: [[1, 2, 0, 3300, 0.2, 0.3, 1, 0.5, 0.2]],
  seed: 44,
  total: 2,
  mode: "files",
};

test("each terminal theme shows an active file and removes it when the file is deleted", () => {
  const scenes = views.map((theme) => {
    const frame = (progress) =>
      Buffer.from(
        createScene(data, { title: "Test" }, "truecolor")(
          80,
          24,
          progress,
          theme,
        ),
      ).toString();
    const middle = frame(0.5);
    assert.match(middle, /[▀▄\u2801-\u28ff]/);
    assert.match(middle, /1\/2/);
    assert.doesNotMatch(frame(1), /[▀▄\u2801-\u28ff]/);
    assert.equal(frame(0.5), middle);
    return middle;
  });
  assert.equal(new Set(scenes).size, views.length);
});

test("tiny terminals can resize and hidden labels stay hidden", () => {
  const draw = createScene(
    data,
    { title: "Private", "no-labels": true },
    "none",
  );
  assert.match(Buffer.from(draw(30, 10, 0, "classic")).toString(), /Resize/);
  const frame = Buffer.from(
    draw(60, 20, 0.5, "classic", true, true),
  ).toString();
  assert.match(frame, /resume/);
  assert.doesNotMatch(frame, /Private|commits/);
});

test("interactive playback refuses a pipe without emitting control sequences", () => {
  const result = spawnSync(process.execPath, ["cli/run.js", "--tui"], {
    encoding: "utf8",
  });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /interactive terminal/);
  assert.doesNotMatch(result.stderr, /\x1b/);
});

test("isometric views rotate geometry independently of labels and work in monochrome", () => {
  const scene = {
    ...data,
    branches: [...data.branches, [1, 2, 1, 4000, 0.4, 0.2, 0.5, 1, 0.2]],
  };
  for (const theme of ["city", "terraces", "grove"]) {
    const render = (angle, colors = "truecolor") =>
      Buffer.from(
        createScene(scene, { title: "Test", angle, "no-labels": true }, colors)(
          80,
          24,
          0.7,
          theme,
        ),
      ).toString();
    const turns = [0, 90, 180, 270].map((a) => render(a));
    assert.equal(new Set(turns).size, 4, theme);
    assert.equal(render(0), turns[0]);
    assert.match(render(90, "none"), /[\u2801-\u28ff]/);
  }
});
test("web and terminal themes stay separate", () => {
  const result = spawnSync(
    process.execPath,
    ["cli/run.js", "--theme", "city"],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Unknown theme/);
});

test("the artwork keeps moving between commits and seeking restores it", () => {
  for (const theme of views) {
    const draw = createScene(
      data,
      { title: "Test", "no-labels": true },
      "truecolor",
    );
    // Both positions have the same commit and progress bar cell.
    const frame = (p) => Buffer.from(draw(80, 24, p, theme));
    const start = frame(0.5);
    assert.ok(start.length);
    const idle = frame(0.5);
    assert.notDeepEqual(frame(0.506), idle, theme);
    assert.notDeepEqual(frame(0.5), idle, theme);
    assert.deepEqual(frame(0.5), idle, theme);
  }
});
