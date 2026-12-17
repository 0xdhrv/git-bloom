#!/usr/bin/env node
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { basename, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { preview } from "./preview.js";
import { history } from "./history.js";
import { styles } from "../dist/score.js";
import { themes } from "../dist/themes.js";
const assets = fileURLToPath(new URL("../dist/", import.meta.url));
const help = `git-bloom [repository] [options]
Generate an interactive static site from a local Git repository (default .).

  --ui                 Run the browser app locally without a checkout
  -o, --out DIR        New output directory (default git-bloom-site)
  --ref REV            Revision to visualize (default HEAD)
  --mode files|extensions   Count files or Raycast extension manifests
  --theme NAME         ${Object.keys(themes).join(", ")}
  --title TEXT         Heading (default repository folder name)
  --font FILE          Copy your licensed WOFF2 webfont into the output
  --mp4 FILE           Export a movie with Chrome
  --png FILE           Export a still of the completed graph
  --shape NAME         portrait, square or landscape
  --duration N         44, 22 or 11 seconds
  --sound NAME         classic, lofi or ambient
  --intro TEXT         Opening title for 1.5 seconds
  --outro TEXT         Closing title for 1.5 seconds
  --no-labels          Hide the title and counts on the graph
  --silent             Omit the soundtrack from the movie
  --serve              Start a loopback preview until Ctrl+C
  --json               Print a machine-readable summary
  -h, --help           Show this help
  -v, --version        Show package version

Examples
  git-bloom . -o ./history --serve
  git-bloom . --theme loops --mp4 loops.mp4
  python3 -m http.server 8080 --bind 127.0.0.1 -d ./history`;
let temp, server;
async function main() {
  const {
    values: v,
    positionals,
    tokens,
  } = parseArgs({
    allowPositionals: true,
    tokens: true,
    options: {
      ui: { type: "boolean" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
      png: { type: "string" },
      shape: { type: "string", default: "portrait" },
      duration: { type: "string", default: "44" },
      mp4: { type: "string" },
      sound: { type: "string" },
      intro: { type: "string" },
      outro: { type: "string" },
      "no-labels": { type: "boolean" },
      silent: { type: "boolean" },
      serve: { type: "boolean" },
      json: { type: "boolean" },
      out: { type: "string", short: "o" },
      mode: { type: "string", default: "files" },
      ref: { type: "string", default: "HEAD" },
      font: { type: "string" },
      theme: { type: "string", default: "classic" },
      title: { type: "string" },
    },
  });
  if (v.help) {
    console.log(help);
    process.exit(0);
  }
  if (v.version) {
    console.log(
      JSON.parse(readFileSync(new URL("../package.json", import.meta.url)))
        .version,
    );
    process.exit(0);
  }
  if (v.ui) {
    if (
      tokens.some(
        (t) => t.kind !== "option" || !["ui", "json"].includes(t.name),
      )
    )
      throw Error("Use --ui alone or with --json. Use --serve for a checkout.");
    server = await preview(assets, { ui: true });
    console.log(v.json ? JSON.stringify({ url: server.url }) : server.url);
    return;
  }
  if (positionals.length > 1 || !["files", "extensions"].includes(v.mode))
    throw Error(
      "Expected one repository and --mode files or extensions. See --help.",
    );
  if (!Object.hasOwn(themes, v.theme))
    throw Error("Unknown theme. See --help.");
  if (v.sound !== undefined && !Object.hasOwn(styles, v.sound))
    throw Error("Unknown sound. See --help.");
  if ((v.intro !== undefined || v.outro !== undefined) && !v.mp4)
    throw Error("Intro and outro require --mp4.");
  if (
    [v.intro, v.outro].some(
      (text) => text !== undefined && (!text.trim() || text.length > 80),
    )
  )
    throw Error("Use 1–80 characters for each title card.");
  const repo = resolve(positionals[0] ?? ".");
  if (v.mp4 !== undefined && v.png !== undefined)
    throw Error("Choose one of --mp4 or --png.");
  const target = v.mp4 ?? v.png;
  if (
    target !== undefined &&
    !(v.mp4 !== undefined ? /\.mp4$/i : /\.png$/i).test(target)
  )
    throw Error("Use a matching .mp4 or .png filename.");
  if (
    !["portrait", "square", "landscape"].includes(v.shape) ||
    !["44", "22", "11"].includes(v.duration)
  )
    throw Error("Invalid shape or duration. See --help.");
  if (target && existsSync(target))
    throw Error("Export already exists. Pick another filename.");
  if (target && !v.out && !v.serve)
    temp = mkdtempSync(join(tmpdir(), "git-bloom-"));
  const out = temp ? join(temp, "site") : resolve(v.out ?? "git-bloom-site");
  const title = (v.title || basename(repo))
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const font = v.font ? readFileSync(v.font) : null;
  if (font && font.toString("ascii", 0, 4) !== "wOF2")
    throw Error("Expected a WOFF2 font.");
  const { frames, branches, seed, ...summary } = history(repo, v.ref, v.mode);
  const read = (name) => readFileSync(join(assets, name), "utf8");
  const write = (name, data) =>
    writeFileSync(join(out, name), data, { flag: "wx" });
  mkdirSync(out);
  for (const name of [
    "segments.css",
    "theme.css",
    "themes.js",
    "movie.js",
    "logo.svg",
    "ui.js",
    "ui-LICENSE.txt",
    "encode.js",
    "mediabunny-LICENSE.txt",
    "app.js",
    "torph.mjs",
    "torph-LICENSE.txt",
    "Inter.woff2",
    "Inter-OFL.txt",
    "rhythm.js",
    "score.js",
    "fractals.js",
  ])
    copyFileSync(join(assets, name), join(out, name));
  if (font) write("font.woff2", font);
  else {
    for (const name of ["OpenMono-Regular.woff2", "OpenMono-OFL.txt"])
      copyFileSync(join(assets, name), join(out, name));
  }
  const css = read("style.css");
  write(
    "style.css",
    font ? css.replace("OpenMono-Regular.woff2", "font.woff2") : css,
  );
  write(
    "index.html",
    read("player.html")
      .replace("<body>", "<body data-site>")
      .replace('default-value="classic"', `default-value="${v.theme}"`)
      .replace(
        "<title>Git Bloom</title>",
        () => "<title>" + title + " — Git History</title>",
      )
      .replace('  <meta name="robots" content="noindex" />', "")
      .replace(
        /<header>[\s\S]*?<\/header>/,
        () => "<header><h1>" + title + "</h1></header>",
      ),
  );
  write(
    "history.json",
    JSON.stringify({
      frames,
      branches,
      seed,
      sound: v.sound,
      mode: v.mode,
      title: v.title || basename(repo),
      normalized: true,
    }),
  );
  if (summary.shallow)
    console.error(
      "Shallow checkout detected. Only reachable local history is included.",
    );
  if (v.serve || target) server = await preview(out, { font });
  if (target) {
    const { video } = await import("./video.js");
    await video(server.url, resolve(target), v);
  }
  const result = {
    ...summary,
    out: temp ? undefined : out,
    png: v.png && resolve(v.png),
    mp4: v.mp4 && resolve(v.mp4),
    url: v.serve ? server.url : undefined,
  };
  if (!v.serve) server?.close();
  console.log(
    v.json
      ? JSON.stringify(result)
      : [result.out, result.mp4, result.png, result.url]
          .filter(Boolean)
          .join("\n"),
  );
}
try {
  await main();
} catch (error) {
  server?.close();
  console.error("git-bloom: " + (error.stderr?.trim() || error.message));
  process.exitCode = 1;
} finally {
  if (temp) rmSync(temp, { recursive: true, force: true });
}
