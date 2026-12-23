import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { animatedWebP } from "../dist/webp.js";

// A tiny RIFF fixture exercises odd-length chunk padding and metadata removal.
// Chrome smoke tests decode the actual canvas output.
const canvas = {
  width: 320,
  height: 240,
  toBlob(done) {
    done(
      new Blob(
        [
          "RIFF",
          Uint8Array.of(24, 0, 0, 0),
          "WEBPJUNK",
          Uint8Array.of(1, 0, 0, 0, 0, 0),
          "VP8 ",
          Uint8Array.of(1, 0, 0, 0, 1, 0),
        ],
        { type: "image/webp" },
      ),
    );
  },
};
test("animated WebP loops, reaches both endpoints and preserves exact duration", async () => {
  for (const seconds of [11, 22, 44]) {
    const frames = [],
      progress = [];
    const blob = await animatedWebP(
      canvas,
      (i) => frames.push(i),
      (p) => progress.push(p),
      new AbortController().signal,
      seconds,
    );
    const bytes = Buffer.from(await blob.arrayBuffer());
    assert.equal(blob.type, "image/webp");
    assert.equal(bytes.readUInt32LE(4), bytes.length - 8);
    assert.equal(bytes.toString("ascii", 8, 16), "WEBPVP8X");
    assert.equal(bytes[20], 2);
    assert.equal(bytes.readUIntLE(24, 3), 319);
    assert.equal(bytes.readUIntLE(27, 3), 239);
    assert.equal(bytes.toString("ascii", 30, 34), "ANIM");
    assert.equal(bytes.readUInt16LE(42), 0);
    let duration = 0,
      count = 0;
    for (let p = 44; p < bytes.length; p += 8 + bytes.readUInt32LE(p + 4)) {
      assert.equal(bytes.toString("ascii", p, p + 4), "ANMF");
      assert.equal(bytes.toString("ascii", p + 24, p + 28), "VP8 ");
      duration += bytes.readUIntLE(p + 20, 3);
      count++;
    }
    assert.equal(count, 12 * seconds);
    assert.equal(duration, seconds * 1000);
    assert.equal(frames[0], 0);
    assert.equal(frames.at(-1), 1320);
    assert.equal(progress.at(-1), 100);
  }
});
test("WebP cancellation stops encoding and unsupported browsers get an error", async () => {
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(
    animatedWebP(
      canvas,
      () => calls++,
      () => controller.abort(),
      controller.signal,
      11,
    ),
    { name: "AbortError" },
  );
  assert.equal(calls, 1);
  await assert.rejects(
    animatedWebP(
      {
        ...canvas,
        toBlob: (done) => done(new Blob([], { type: "image/png" })),
      },
      () => {},
      () => {},
      new AbortController().signal,
      11,
    ),
    /cannot encode WebP/,
  );
});
test("CLI rejects incompatible transparent PNG and animated WebP options before launching Chrome", () => {
  for (const [args, message] of [
    [["--transparent"], /requires --png/],
    [["--transparent", "--webp", "x.webp"], /requires --png/],
    [["--webp", "bad.png"], /\.webp filename/],
    [["--webp", "x.webp", "--sound", "classic"], /silent/],
    [["--webp", "x.webp", "--png", "x.png"], /Choose one/],
    [["--webp", "x.webp", "--tui"], /Terminal mode/],
    [["--webp", "web/media/fern.webp"], /already exists/],
  ])
    assert.throws(
      () =>
        execFileSync(process.execPath, ["cli/run.js", ...args], {
          stdio: "pipe",
        }),
      message,
    );
});
