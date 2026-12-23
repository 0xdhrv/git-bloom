import { ranges } from "../dist/wallpaper.js";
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
        "MP4, WebP and PNG export require Google Chrome. Install Chrome or set CHROME_PATH to a compatible browser.",
      );
    });
  try {
    const page = await browser.newPage({ acceptDownloads: true });
    await page.goto(url);
    await page.waitForSelector("#save:enabled");
    await page.click("#save");
    if (options.wallpaper) {
      await page.click('#format [value="wallpaper"]');
      if (/\.mp4$/i.test(options.wallpaper)) {
        await page.selectOption("#wall-type", "mp4");
        await page.selectOption("#wall-motion", options.motion ?? "drift");
        await page.selectOption("#wall-duration", options.duration);
      }
      if (options.size) {
        await page.selectOption("#screen-size", "custom");
        const [width, height] = options.size.split("x");
        await page.fill("#wall-width", width);
        await page.fill("#wall-height", height);
      }
      await page.evaluate(
        (settings) => {
          for (const [key, value] of Object.entries(settings)) {
            const input = document.getElementById(key);
            input.value = value;
            input.dispatchEvent(new Event("input", { bubbles: true }));
          }
        },
        {
          ...Object.fromEntries(
            Object.keys(ranges)
              .filter((key) => options[key] !== undefined)
              .map((key) => [key, options[key]]),
          ),
          ...(options.background && {
            "wall-background": options.background.startsWith("gradient:")
              ? "gradient"
              : "solid",
            "wall-color": options.background.slice(-7),
          }),
        },
      );
    } else {
      for (const [group, value] of [
        ["shape", options.shape],
        ["format", options.png ? "png" : options.webp ? "webp" : "mp4"],
        ["length", options.duration],
      ]) {
        if (group === "length" && options.png) continue;
        await page.click(
          "#" + group + ' ui-segmented-control-item[value="' + value + '"]',
        );
      }
      if (options.transparent) await page.check("#transparent");
      if (options.mp4) {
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
    }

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
