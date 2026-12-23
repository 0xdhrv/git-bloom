import { createServer } from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
export async function preview(dir, { font, ui, port = 0 } = {}) {
  const types = {
    "index.html": "text/html",
    "logo.svg": "image/svg+xml",
    "webp.js": "text/javascript",
    "movie.js": "text/javascript",
    "themes.js": "text/javascript",
    "ui.js": "text/javascript",
    "encode.js": "text/javascript",
    "app.js": "text/javascript",
    "torph.mjs": "text/javascript",
    "segments.css": "text/css",
    "theme.css": "text/css",
    "style.css": "text/css",
    "Inter.woff2": "font/woff2",
    "history-options.js": "text/javascript",
    "rhythm.js": "text/javascript",
    "score.js": "text/javascript",
    "sonnet.js": "text/javascript",
    "wallpaper.js": "text/javascript",
    "fractals.js": "text/javascript",
  };
  if (ui) {
    Object.assign(types, {
      "share.js": "text/javascript",
      "embed.html": "text/html",
      "embed.js": "text/javascript",
      "player.html": "text/html",
      "home.css": "text/css",
      "site.js": "text/javascript",
      "listen.js": "text/javascript",
      "sound.html": "text/html",
      "docs.html": "text/html",
      "examples.html": "text/html",
      "robots.txt": "text/plain",
      "sitemap.xml": "application/xml",
      "home.js": "text/javascript",
      "github.js": "text/javascript",
      "timeline.js": "text/javascript",
      "layout.js": "text/javascript",
      "log-worker.js": "text/javascript",
    });
    for (const name of readdirSync(join(dir, "media"))) {
      if (/\.(png|webp)$/.test(name))
        types["media/" + name] = "image/" + name.split(".").pop();
    }
  } else types["history.json"] = "application/json";
  if (font) types["font.woff2"] = "font/woff2";
  else types["OpenMono-Regular.woff2"] = "font/woff2";
  const files = new Map(
    Object.entries(types).map(([name, type]) => [
      "/" + name,
      { type, data: readFileSync(join(dir, name)) },
    ]),
  );
  const server = createServer((req, res) => {
    const path = req.url.split("?")[0];
    const file =
      files.get(path === "/" ? "/index.html" : path) ??
      files.get(path + ".html");
    if (!file || req.headers.host !== "127.0.0.1:" + server.address().port)
      return res.writeHead(404).end();
    res.writeHead(200, {
      "Content-Type": file.type,
      "Content-Length": file.data.length,
    });
    res.end(file.data);
  });
  return new Promise((resolve, reject) => {
    server.on("error", reject);
    server.listen(port, "127.0.0.1", () =>
      resolve({
        url: "http://127.0.0.1:" + server.address().port + "/",
        close: () => server.close(),
      }),
    );
  });
}
