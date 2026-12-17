import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { views } from "../cli/terminal.js";
import { scene } from "../dist/movie.js";
import { themes } from "../dist/themes.js";
import { compose, styles } from "../dist/score.js";
import { fromDates } from "../dist/timeline.js";

test("early styles lead the theme menu and every example has a preview", () => {
  assert.deepEqual(Object.keys(themes).slice(0, 5), [
    "classic",
    "pixelated",
    "loops",
    "stars",
    "ink",
  ]);
  const page = readFileSync("dist/examples.html", "utf8");
  for (const id of Object.keys(themes)) {
    assert.ok(page.includes("/?theme=" + id));
    assert.equal(
      readFileSync("dist/media/" + id + ".webp").toString("ascii", 8, 12),
      "WEBP",
    );
  }
});

test("title cards leave the full timeline inside the selected runtime", () => {
  for (const duration of [11, 22, 44]) {
    for (const intro of [true, false])
      for (const outro of [true, false]) {
        const read = (t) =>
          scene((t * 1320) / duration, duration, intro, outro);
        assert.equal(read(0).opacity, Number(intro));
        assert.equal(read(duration).opacity, Number(outro));
        assert.equal(read(intro ? 1.5 : 0).frame, 0);
        assert.equal(read(outro ? duration - 1.5 : duration).frame, 1320);
        assert.equal(read(duration / 2).opacity, 0);
      }
  }
});

test("four distinct scores and a Classic final tonic", () => {
  const { frames, seed } = fromDates([10, 20, 300, 500], "sample");
  const scores = Object.keys(styles).map((style) =>
    compose(frames, seed, 11, style),
  );
  assert.equal(new Set(scores.map((s) => JSON.stringify(s))).size, 4);
  const piano = scores[0];
  assert.deepEqual(
    piano.slice(0, 5).map((n) => n[1] - piano[0][1]),
    [0, 16, 19, 23, 26],
  );
  assert.equal(piano.find((n) => n[0] === 8.25)[1], piano[0][1]);
});

test("each page has a distinct canonical URL and a 1200 × 630 card", () => {
  for (const id of ["home", "docs", "examples", "sound"]) {
    const page = readFileSync(
      "dist/" + (id === "home" ? "index" : id) + ".html",
      "utf8",
    );
    const origin = "https://git-bloom.dhrv.pw/";
    const url = origin + (id === "home" ? "" : id);
    assert.ok(page.includes('rel="canonical" href="' + url + '"'));
    assert.ok(page.includes('property="og:url" content="' + url + '"'));
    assert.ok(
      page.includes(
        'property="og:image" content="' + origin + "media/" + id + '.png"',
      ),
    );
    assert.equal(page.match(/<title>/g).length, 1);
    const metadata = JSON.parse(
      page.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1],
    );
    const [site, current] = metadata["@graph"];
    assert.equal(site.url, origin);
    assert.equal(current.url, url);
    assert.equal(current.isPartOf["@id"], site["@id"]);
    assert.ok(page.includes("<title>" + current.name + "</title>"));
    assert.ok(
      page.includes('property="og:image" content="' + current.image + '"'),
    );
    const alt = page.match(/property="og:image:alt" content="([^"]+)"/)[1];
    assert.ok(page.includes('name="twitter:image:alt" content="' + alt + '"'));
    if (id === "home") {
      const manifest = JSON.parse(readFileSync("package.json", "utf8"));
      assert.equal(current.mainEntity.softwareVersion, manifest.version);
      assert.ok(
        current.mainEntity.sameAs.includes(
          "https://github.com/0xdhrv/git-bloom",
        ),
      );
      assert.ok(
        current.mainEntity.sameAs.includes(
          "https://www.npmjs.com/package/git-bloom",
        ),
      );
    }
    const image = readFileSync("dist/media/" + id + ".png");
    assert.deepEqual(
      [image.readUInt32BE(16), image.readUInt32BE(20)],
      [1200, 630],
    );
  }
});

test("the terminal guide covers every CLI theme in playback order", () => {
  const docs = readFileSync("dist/docs.html", "utf8");
  const choices = Array.from(
    docs.matchAll(/name="view"\s+value="([a-z]+)"/g),
    (match) => match[1],
  );
  assert.deepEqual(choices, views);
  for (const view of views) {
    const frame = readFileSync("dist/media/terminal-" + view + ".webp");
    assert.equal(frame.toString("ascii", 8, 12), "WEBP");
  }
});

test("wallpaper dimensions support 5K and reject oversized canvases", async () => {
  const { dimensions } = await import("../dist/wallpaper.js");
  assert.deepEqual(dimensions("5120x2880"), [5120, 2880]);
  assert.deepEqual(dimensions("1290x2796"), [1290, 2796]);
  for (const value of ["1x1", "3840x", "1920x1080px", "8192x1000", "5000x5000"])
    assert.equal(dimensions(value), null);
});

test("wallpaper loops close without a repeated end frame or a change in velocity", async () => {
  const { loopPose } = await import("../dist/wallpaper.js");
  for (const motion of ["drift", "orbit"]) {
    const pose = (progress) => {
      const { cycle, turn, scale } = loopPose(progress, motion);
      return [
        Math.sin(cycle),
        Math.cos(cycle),
        Math.sin(turn),
        Math.cos(turn),
        scale,
      ];
    };
    const start = pose(0);
    assert.deepEqual(pose(1), start);
    for (const seconds of [11, 22, 44]) {
      const step = 1 / (30 * seconds);
      const last = pose(1 - step),
        next = pose(step);
      assert.notDeepEqual(last, start);
      for (let i = 0; i < start.length; i++) {
        assert.ok(Math.abs(start[i] - last[i] - (next[i] - start[i])) < 0.0004);
      }
    }
  }
});
