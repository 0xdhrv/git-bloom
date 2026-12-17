import { readFile, writeFile } from "node:fs/promises";
import { themes } from "../web/themes.js";

const origin = "https://git-bloom.dhrv.pw";
export const pages = {
  home: [
    "Create",
    "Git Bloom — Animate your Git history",
    "Turn a public GitHub repository or local Git log into an interactive animation. Choose a visual style, generate music and export an MP4 or PNG.",
  ],
  docs: [
    "Docs",
    "Git Bloom docs — Browser and CLI guide",
    "Preview eight terminal themes, play Git history with --tui, record an asciicast with --cast, or export a website, video or image.",
  ],
  sound: [
    "Sound",
    "Git Bloom sound — Music from commits",
    "Listen to Classic, Lo-fi and Ambient previews and hear how Git Bloom turns commit activity into a soundtrack.",
  ],
  examples: [
    "Examples",
    "Git Bloom examples — Git history visualizations",
    "Explore 14 animated Git history styles, from Classic and Pixels to recursive trees, ferns and snowflakes. Try each one in the browser.",
  ],
};
const path = (key) => (key === "home" ? "/" : "/" + key);

export async function buildPages(version) {
  const shell = await readFile("web/index.html", "utf8");
  for (const [key, [, title, description]] of Object.entries(pages)) {
    const url = origin + path(key),
      image = origin + "/media/" + key + ".png";
    const meta = `<title>${title}</title>
    <meta name="description" content="${description}" />
    <link rel="canonical" href="${url}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Git Bloom" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${key === "home" ? "Classic Git Bloom visualization to the right of the Git Bloom logo and title" : title}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${image}" />`;
    const nav = Object.entries(pages)
      .map(
        ([id, [label]]) =>
          `<a href="${path(id)}"${key === id ? ' aria-current="page"' : ""}>${label}</a>`,
      )
      .join("");
    const body = await readFile("pages/" + key + ".html", "utf8");
    const gallery = Object.entries(themes)
      .map(
        ([id, label]) =>
          `<a href="/?theme=${id}"><img src="/media/${id}.webp" width="500" height="380" alt="" loading="lazy" /><span>${label} <span aria-hidden="true">↗</span></span></a>`,
      )
      .join("");
    const html = shell
      .replace("{{META}}", meta)
      .replace("{{NAV}}", nav)
      .replace("{{BODY}}", body.replace("{{GALLERY}}", gallery))
      .replace("{{VERSION}}", version);
    await writeFile("dist/" + (key === "home" ? "index" : key) + ".html", html);
  }
  await writeFile(
    "dist/robots.txt",
    `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`,
  );
  await writeFile(
    "dist/sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${Object.keys(pages)
  .map((key) => `<url><loc>${origin}${path(key)}</loc></url>`)
  .join("\n")}
</urlset>`,
  );
}
