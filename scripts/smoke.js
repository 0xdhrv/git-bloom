import { themes } from "../web/themes.js";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { once } from "node:events";
import { chromium } from "playwright-core";

const cli = spawn(process.execPath, ["cli/run.js", "--ui", "--json"], {
  stdio: ["ignore", "pipe", "inherit"],
});
const lines = createInterface({ input: cli.stdout });
let browser;
try {
  const { value } = await lines[Symbol.asyncIterator]().next();
  assert.ok(value, "The CLI exited before starting the browser app");
  const { url } = JSON.parse(value);
  browser = await chromium.launch(
    process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: "chrome" },
  );
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(url + "?theme=rings");
  const player = page.frameLocator("#preview");
  await player.locator('html[data-theme="rings"] #play:enabled').waitFor();
  const orange = "rgb(255, 105, 0)";
  const background = (control) =>
    control.evaluate((el) => getComputedStyle(el).backgroundColor);
  for (const mode of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: mode });
    await page.locator('html[data-mode="' + mode + '"]').waitFor();
    assert.equal(await background(page.locator("#generate")), orange);
    assert.equal(
      await page.locator("#agent").evaluate((el) => getComputedStyle(el).color),
      mode === "light" ? "rgb(166, 64, 0)" : orange,
    );
  }
  for (const theme of Object.keys(themes)) {
    await player.locator("ui-select-trigger button").click();
    await player.locator(`ui-select-item[value="${theme}"]`).click();
    await player
      .locator(`html[data-theme="${theme}"]`)
      .waitFor({ state: "attached" });
    assert.equal(await background(player.locator("#download")), orange, theme);
  }
  const timeline = player.getByRole("slider", { name: "History timeline" });
  const speed = player.getByLabel("Playback speed");
  const jump = player.getByLabel("Jump to milestone");
  assert.deepEqual(await speed.locator("option").allTextContents(), [
    "0.25×",
    "0.5×",
    "1×",
    "2×",
    "4×",
  ]);
  await jump.selectOption({ label: "100 commits" });
  const countAtSlider = async () =>
    Number(
      (await timeline.getAttribute("aria-valuetext"))
        .split(", ")[1]
        .split(" ")[0],
    );
  assert.ok((await countAtSlider()) >= 100);
  await timeline.press("ArrowLeft");
  assert.ok((await countAtSlider()) < 100);
  await jump.selectOption({ label: "First commit" });
  assert.equal(await timeline.inputValue(), "0");
  // Advance the player clock deterministically, including a mid-playback speed change.
  const positions = await speed.evaluate((select) => {
    const original = window.requestAnimationFrame;
    const now = performance.now();
    performance.now = () => now;
    let tick;
    window.requestAnimationFrame = (fn) => {
      if (fn.name !== "tick") return original(fn);
      tick = fn;
      return 0;
    };
    const play = document.querySelector("#play");
    const slider = document.querySelector(".track input");
    const result = [];
    try {
      play.click();
      for (const rate of ["0.25", "4"]) {
        select.value = rate;
        select.dispatchEvent(new Event("change"));
        result.push(+slider.value);
        tick(performance.now() + 1000);
        result.push(+slider.value);
      }
      play.click();
    } finally {
      delete performance.now;
      window.requestAnimationFrame = original;
    }
    return result;
  });
  assert.deepEqual(positions, [0, 7, 7, 127]);
  await speed.selectOption("2");
  await player.locator("#sound").click();
  await player.locator("#play").click();
  await player.locator(".activity .played").first().waitFor();
  assert.equal(
    await background(player.locator(".activity .played").first()),
    orange,
  );
  await player.locator("#play").click();
  assert.equal(await player.locator("output").textContent(), "");
  await page.route("https://api.github.com/**", (route) =>
    route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: [{ sha: "abc", commit: { committer: { date: "2026-01-01" } } }],
    }),
  );
  await page.fill("#url", "git@github.com:owner/demo.git.git");
  await page.click("#filter-toggle");
  await page.fill("#path", "src/app");
  const request = page.waitForRequest("https://api.github.com/**");
  await page.click("#generate");
  assert.equal(
    new URL((await request).url()).pathname,
    "/repos/owner/demo.git/commits",
  );
  await player.getByText("owner/demo.git", { exact: true }).waitFor();
  assert.equal(
    new URL((await request).url()).searchParams.get("path"),
    "src/app",
  );
  assert.equal(await speed.inputValue(), "2");
  // Capture the actual copy actions without touching the user's clipboard.
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    });
  });
  await page.fill("#path", "unapplied");
  await page.click("#copy-link");
  const copied = new URL(await page.evaluate(() => window.copied));
  assert.equal(copied.searchParams.get("path"), "src/app");
  assert.equal(copied.searchParams.get("ref"), "abc");
  assert.equal(copied.searchParams.get("speed"), "2");
  await page.click("#copy-embed");
  const embed = await page.evaluate(() => window.copied);
  const shared = await browser.newPage();
  const requests = [];
  shared.on("pageerror", (error) => errors.push(error.message));
  await shared.route("https://api.github.com/**", (route) => {
    requests.push(new URL(route.request().url()));
    return route.fulfill({
      headers: { "access-control-allow-origin": "*" },
      json: [{ sha: "abc", commit: { committer: { date: "2026-01-01" } } }],
    });
  });
  await shared.goto(url + copied.search);
  const restored = shared.frameLocator("#preview");
  await restored.getByText("owner/demo.git", { exact: true }).waitFor();
  assert.equal(await restored.locator("#speed").inputValue(), "2");
  assert.equal(await shared.inputValue("#path"), "src/app");
  const localEmbed = embed.replace(copied.origin + "/", url);
  // Host the snippet on a different loopback origin, as a blog would.
  const host = createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(localEmbed);
  });
  host.listen(0, "127.0.0.1");
  await once(host, "listening");
  try {
    await shared.goto("http://127.0.0.1:" + host.address().port + "/");
  } finally {
    host.close();
  }
  const widget = shared.frameLocator("iframe").frameLocator("iframe");
  await widget.getByText("owner/demo.git", { exact: true }).waitFor();
  await widget.locator("#play").click();
  await widget.locator(".activity .played").first().waitFor();
  assert.equal(requests.length, 2);
  for (const request of requests) {
    assert.equal(request.searchParams.get("sha"), "abc");
    assert.equal(request.searchParams.get("path"), "src/app");
  }
  await shared.close();
  await page.fill("#path", "");
  const title = page.getByLabel("Title", { exact: true });
  assert.ok(await title.isHidden());
  await page.setInputFiles("#file", {
    name: "bloom.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("1700000000\n1700086400\n"),
  });
  await player.getByText("bloom", { exact: true }).waitFor();
  assert.equal(await title.inputValue(), "bloom");
  assert.ok(await page.locator("#share").isHidden());
  assert.ok(!new URL(page.url()).searchParams.has("repo"));
  await title.fill("");
  await player.getByText("My repo", { exact: true }).waitFor();
  await title.fill("  Project <One>  ");
  await player.getByText("Project <One>", { exact: true }).waitFor();
  assert.equal(
    await player.locator("#opening").getAttribute("placeholder"),
    "Project <One>",
  );
  assert.ok(!page.url().includes("Project"));
  await page.locator("#start-day").press("ArrowRight");
  assert.equal(await page.inputValue("#since"), "2023-11-15");
  await page.click("#apply-filters");
  await player
    .locator('.track input[aria-valuetext*="15 Nov 2023, 1 commit"]')
    .waitFor();
  assert.equal(await title.inputValue(), "Project <One>");
  await page.click("#clear-filters");
  await player
    .locator('.track input[aria-valuetext*="15 Nov 2023, 2 commits"]')
    .waitFor();
  await page.click("#filter-toggle");
  await player.locator("#save:enabled").waitFor();
  await player.locator("#style").selectOption("lofi");
  await player.locator("#save").click();
  assert.equal(await player.locator("#music").inputValue(), "lofi");
  await player.locator("#intro").check();
  await player.locator("#opening").fill("First commit");
  await player.locator('#format [value="png"]').click();
  await player.locator("#video-settings").waitFor({ state: "hidden" });
  // Decode exported bytes in Chrome. Check real alpha and animation, not just file names.
  async function exportMedia(ext) {
    const saved = page.waitForEvent("download", { timeout: 120000 });
    await player.locator("#download").click();
    const download = await saved;
    assert.ok(download.suggestedFilename().endsWith("." + ext));
    const path = url + "test." + ext;
    const downloadPath = await download.path();
    await page.route(
      path,
      (route) =>
        route.fulfill({
          body: readFileSync(downloadPath),
          contentType: "image/" + ext,
        }),
      { times: 1 },
    );
    return path;
  }
  assert.ok(!(await player.locator("#transparent").isChecked()));
  const opaque = await exportMedia("png");
  assert.equal(
    await page.evaluate(async (path) => {
      const bitmap = await createImageBitmap(await (await fetch(path)).blob());
      const ctx = new OffscreenCanvas(1, 1).getContext("2d");
      ctx.drawImage(bitmap, 0, 0);
      return ctx.getImageData(0, 0, 1, 1).data[3];
    }, opaque),
    255,
  );
  await player.locator("#save:enabled").click();
  await player.locator("#transparent").check();
  const clear = await exportMedia("png");
  const alpha = await page.evaluate(async (path) => {
    const image = await createImageBitmap(await (await fetch(path)).blob());
    const canvas = new OffscreenCanvas(image.width, image.height);
    const ctx = canvas.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
    let visible = 0;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i]) visible++;
    return [
      pixels[3],
      pixels.at(-1),
      visible > 0,
      visible < (image.width * image.height) / 2,
    ];
  }, clear);
  assert.deepEqual(alpha, [0, 0, true, true]);
  await player.locator("#save:enabled").click();
  await player.locator('#format [value="webp"]').click();
  await player.locator('#length [value="11"]').click();
  assert.ok(await player.locator("#transparent").isHidden());
  assert.ok(await player.locator("#music").isHidden());
  const animated = await exportMedia("webp");
  const info = await page.evaluate(async (path) => {
    const decoder = new ImageDecoder({
      type: "image/webp",
      data: await (await fetch(path)).arrayBuffer(),
    });
    await decoder.tracks.ready;
    const track = decoder.tracks.selectedTrack;
    const result = [
      track.animated,
      track.frameCount,
      track.repetitionCount === Infinity,
    ];
    for (const frameIndex of [0, track.frameCount - 1]) {
      const { image } = await decoder.decode({ frameIndex });
      result.push(
        image.displayWidth,
        image.displayHeight,
        image.timestamp + image.duration,
      );
      image.close();
    }
    decoder.close();
    return result;
  }, animated);
  assert.deepEqual(info, [
    true,
    132,
    true,
    720,
    1280,
    83000,
    720,
    1280,
    11000000,
  ]);
  await player.locator("#save:enabled").click();
  await player.locator('#format [value="wallpaper"]').click();
  await player.locator("#screen-size").selectOption("custom");
  await player.locator("#wall-width").fill("9000");
  assert.ok(await player.locator("#download").isDisabled());
  await player.locator("#wall-width").fill("800");
  await player.locator("#wall-height").fill("600");
  await player.locator('#wall-settings [value="framing"]').click();
  await player.locator("#horizontal").fill("20");
  await player.locator('#wall-settings [value="color"]').click();
  await player.locator("#wall-background").selectOption("solid");
  await player.locator("#wall-color").fill("#112233");
  const download = page.waitForEvent("download");
  await player.locator("#download").click();
  const png = readFileSync(await (await download).path());
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [800, 600]);
  await player.locator("#save:enabled").click();
  await player.locator('#wall-settings [value="screen"]').click();
  await player.locator("#wall-type").selectOption("mp4");
  await player.locator("#wall-motion").selectOption("orbit");
  await player.locator("#wall-width").fill("481");
  assert.ok(await player.locator("#download").isDisabled());
  await player.locator("#wall-width").fill("480");
  await player.locator("#wall-height").fill("320");
  assert.equal(await player.locator("#horizontal").inputValue(), "20");
  await player.locator("#wall-play").click();
  const loopDownload = page.waitForEvent("download");
  await player.locator("#download").click();
  const loop = await loopDownload;
  assert.match(loop.suggestedFilename(), /-wallpaper\.mp4$/);
  const mp4 = readFileSync(await loop.path());
  assert.equal(mp4.toString("ascii", 4, 8), "ftyp");
  assert.ok(mp4.includes("vide") && !mp4.includes("soun"));
  await page.locator("summary").first().click();
  await page.locator('details [value="mp4"]').click();
  assert.match(
    await page.locator("#command").innerText(),
    /--sound lofi --mp4/,
  );
  await page.locator("summary").first().click();
  await page.click("#reset");
  await player.getByText("Sample", { exact: true }).waitFor();
  assert.ok(await title.isHidden());
  const desktop = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 720 });
  const agents = page.locator("summary").last();
  await agents.focus();
  await page.keyboard.press("Enter");
  await page.locator("#agent").waitFor();
  assert.match(await page.locator("#prompt").innerText(), /--sound lofi/);
  assert.equal(
    await page.locator("html").evaluate((el) => el.scrollWidth),
    320,
  );
  for (const link of await page.locator("nav a").all()) {
    const box = await link.boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44);
  }
  await page.keyboard.press("Space");
  await page.locator("#agent").waitFor({ state: "hidden" });
  // Match the Create page at both ends of the responsive layout.
  for (const size of [page.viewportSize(), desktop]) {
    await page.setViewportSize(size);
    let reference;
    for (const route of ["", "docs", "examples", "sound"]) {
      await page.goto(url + route);
      const layout = await page.evaluate(async () => {
        await document.fonts.ready;
        const title = document.querySelector("h1");
        const { x, y, width } = title.getBoundingClientRect();
        return {
          x,
          y,
          width,
          fontSize: getComputedStyle(title).fontSize,
          pageWidth: document.documentElement.scrollWidth,
        };
      });
      assert.equal(layout.pageWidth, size.width, route);
      reference ??= layout;
      assert.deepEqual(layout, reference, route);
      if (route === "docs" || route === "sound") {
        const summary = page.locator("summary");
        await summary.click();
        await page.locator("details[open] p").first().waitFor();
      }
    }
  }
  for (const sound of ["classic", "sonnet", "lofi", "ambient"]) {
    const listen = page.locator('[data-sound="' + sound + '"]');
    await listen.scrollIntoViewIfNeeded();
    const initial = await listen.boundingBox();
    await listen.click();
    await page.getByText(/^Stop /).waitFor();
    assert.deepEqual(await listen.boundingBox(), initial);
    await listen.click();
  }
  await page.goto(url + "examples");
  assert.equal(await page.locator(".gallery a").count(), 14);
  await page.goto(url + "docs");
  await page.locator("article").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Local CLI, player, sharing, cross-origin embed, log import and media exports passed.",
  );
} finally {
  lines.close();
  if (cli.exitCode === null) {
    const exit = once(cli, "exit");
    cli.kill();
    await exit;
  }
  await browser?.close();
}
