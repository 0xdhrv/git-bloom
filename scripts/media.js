// Render gallery thumbnails and link cards from the same canvas as the player.
import { chromium } from "playwright-core";
import { writeFile } from "node:fs/promises";
import { preview } from "../cli/preview.js";
import { themes } from "../web/themes.js";
const cards = {
  classic: ["home", "Your Git history", "in motion."],
  crystal: ["docs", "From checkout", "to animation."],
  helix: ["sound", "The sound of", "your commits."],
  canopy: ["examples", "One history.", "Fourteen views."],
};
const domain = await preview("dist", { ui: true });
const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: "chrome" },
);
try {
  const page = await browser.newPage({
    viewport: { width: 980, height: 1100 },
    deviceScaleFactor: 2,
  });
  for (const theme of Object.keys(themes)) {
    await page.goto(domain.url + "?theme=" + theme);
    await page.waitForSelector('#stage[aria-busy="false"]');
    const result = await page.evaluate(
      async ([card, theme]) => {
        await document.fonts.ready;
        const player = document.querySelector("iframe").contentDocument;
        const art = player.querySelector("canvas");
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        function paint(w, h) {
          canvas.width = w;
          canvas.height = h;
          ctx.fillStyle = player.defaultView.getComputedStyle(
            player.body,
          ).backgroundColor;
          ctx.fillRect(0, 0, w, h);
        }
        function graph(x, y, size) {
          const width = (size * art.width) / art.height;
          ctx.imageSmoothingEnabled = theme !== "pixelated";
          ctx.drawImage(art, x - width / 2, y - size * 0.445, width, size);
        }
        paint(500, 380);
        graph(
          250,
          190,
          ["canopy", "crystal", "fern", "sunflower", "rings", "helix"].includes(
            theme,
          )
            ? 535
            : 415,
        );
        const output = {
          [theme + ".webp"]: canvas.toDataURL("image/webp", 0.91),
        };
        if (card) {
          const [key, line1, line2] = card;
          paint(1200, 630);
          const home = key === "home";
          if (home) {
            graph(300, 345, 645);
            const fade = ctx.createLinearGradient(0, 50, 0, 106);
            fade.addColorStop(0, ctx.fillStyle);
            fade.addColorStop(1, "transparent");
            ctx.fillStyle = fade;
            ctx.fillRect(0, 0, 560, 106);
          } else graph(895, 318, 820);
          ctx.save();
          if (home) ctx.translate(540, 0);
          const logo = document.querySelector(".brand img");
          await logo.decode();
          ctx.drawImage(logo, 64, 59, 66, 66);
          ctx.fillStyle = "#fff";
          ctx.font = "650 40px Inter";
          ctx.letterSpacing = "-2px";
          ctx.fillText("Git Bloom", 144, 105);
          ctx.font = "650 73px Inter";
          ctx.letterSpacing = "-3px";
          ctx.fillText(line1, 64, 300);
          ctx.fillText(line2, 64, 384);
          ctx.font = "25px OpenMono";
          ctx.letterSpacing = "0px";
          ctx.fillStyle = "#c3c1cb";
          ctx.fillText("git-bloom.dhrv.pw", 68, 553);
          ctx.restore();
          output[key + ".png"] = canvas.toDataURL();
          if (key === "home") {
            paint(180, 180);
            ctx.drawImage(logo, 22, 22, 136, 136);
            output["icon.png"] = canvas.toDataURL();
          }
        }
        return output;
      },
      [cards[theme], theme],
    );
    for (const [file, data] of Object.entries(result))
      await writeFile(
        "web/media/" + file,
        Buffer.from(data.split(",")[1], "base64"),
      );
  }
} finally {
  await browser.close();
  domain.close();
}
