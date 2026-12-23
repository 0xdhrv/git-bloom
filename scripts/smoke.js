import { themes } from "../web/themes.js";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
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
  console.log("Local CLI, browser player and log import passed.");
} finally {
  lines.close();
  if (cli.exitCode === null) {
    const exit = once(cli, "exit");
    cli.kill();
    await exit;
  }
  await browser?.close();
}
