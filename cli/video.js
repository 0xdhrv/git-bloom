import { chromium } from "playwright-core";
import { copyFile } from "node:fs/promises";
import { constants } from "node:fs";

export async function video(url, file, options) {
  const browser = await chromium
    .launch(
      process.env.CHROME_PATH
        ? { executablePath: process.env.CHROME_PATH }
        : { channel: "chrome" },
    )
    .catch(() => {
      throw Error(
        "MP4 and PNG export require Google Chrome. Install Chrome or set CHROME_PATH to a compatible browser.",
      );
    });
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    await page.goto(url);
    await page.waitForSelector("#save:enabled");
    await page.click("#save");
    for (const [group, value] of [
      ["shape", options.shape],
      ["format", options.png ? "png" : "mp4"],
      ["length", options.duration],
    ]) {
      if (group === "length" && options.png) continue;
      await page.click(
        "#" + group + ' ui-segmented-control-item[value="' + value + '"]',
      );
    }
    if (!options.png) {
      await page.selectOption(
        "#music",
        options.silent ? "none" : (options.sound ?? "classic"),
      );
      for (const [flag, field] of [
        ["intro", "opening"],
        ["outro", "closing"],
      ]) {
        if (!options[flag]) continue;
        await page.check("#" + flag);
        await page.fill("#" + field, options[flag]);
      }
    }
    if (options["no-labels"]) await page.uncheck("#labels");

    const result = Promise.race([
      page.waitForEvent("download", { timeout: 600000 }),
      page
        .waitForSelector("output[data-error]", { timeout: 600000 })
        .then(async (el) => {
          throw Error(await el.textContent());
        }),
    ]);
    await page.click("#download");
    const movie = await result;
    await copyFile(await movie.path(), file, constants.COPYFILE_EXCL);
  } finally {
    await browser.close();
  }
}
