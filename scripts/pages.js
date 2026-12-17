import { readFile, writeFile } from "node:fs/promises";
import { themes } from "../web/themes.js";

const origin = "https://git-bloom.dhrv.pw";
export const pages = {
  home: [
    "Create",
    "Git Bloom — Git history visualizer for browser and terminal",
    "Animate GitHub repositories and local Git history with music. Export MP4 or PNG in the browser, or play and record eight terminal themes with the CLI.",
  ],
  docs: [
    "Docs",
    "Git Bloom docs — Browser and CLI guide",
    "Open public GitHub HTTPS or SSH links, preview terminal themes, record an asciicast, and export static or live wallpapers from the browser or CLI.",
  ],
  sound: [
    "Sound",
    "Git Bloom sound — Music from commits",
    "Listen to Classic, Sonnet, Lo-fi and Ambient previews and hear how Git Bloom turns commit activity into a soundtrack.",
  ],
  examples: [
    "Examples",
    "Git Bloom examples — Git history visualizations",
    "Try 14 Git history visualizations in the browser, from Classic to fractal trees, and preview eight terminal themes including isometric cities.",
  ],
};
const path = (key) => (key === "home" ? "/" : "/" + key);

const cardAlt = {
  home: "Classic Git Bloom tree to the right of the logo and title",
  docs: "Git Bloom guide from checkout to animation with the Crystal visualization",
  sound: "Git Bloom music from commits with a double helix",
  examples:
    "One Git history in fourteen views with a branching Canopy visualization",
};
const repository = "https://github.com/0xdhrv/git-bloom";
const npm = "https://www.npmjs.com/package/git-bloom";

function structuredData(key, url, title, description, image, version) {
  const site = {
    "@type": "WebSite",
    "@id": origin + "/#website",
    name: "Git Bloom",
    url: origin + "/",
  };
  const page = {
    "@type": key === "examples" ? "CollectionPage" : "WebPage",
    "@id": url + "#webpage",
    url,
    name: title,
    description,
    image,
    isPartOf: { "@id": site["@id"] },
  };
  if (key === "home") {
    page.mainEntity = {
      "@type": "WebApplication",
      name: "Git Bloom",
      url,
      description,
      image,
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Web browser",
      softwareVersion: version,
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      author: {
        "@type": "Person",
        name: "Dhruv Suthar",
        url: "https://dhrv.pw/",
      },
      sameAs: [repository, npm],
      license: repository + "/blob/main/LICENSE",
    };
  }
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [site, page],
  });
}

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
    <meta property="og:image:alt" content="${cardAlt[key]}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${image}" />
    <meta name="twitter:image:alt" content="${cardAlt[key]}" />
    <script type="application/ld+json">${structuredData(key, url, title, description, image, version)}</script>`;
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
