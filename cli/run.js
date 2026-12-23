#!/usr/bin/env node
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { basename, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { preview } from "./preview.js";
import { speeds } from "../dist/history-options.js";
import { history } from "./history.js";
import { isometric } from "./isometric.js";
import { dimensions, ranges } from "../dist/wallpaper.js";
import { styles } from "../dist/score.js";
import { themes } from "../dist/themes.js";
const assets = fileURLToPath(new URL("../dist/", import.meta.url));
const help = `git-bloom [repository] [options]
Visualize a local Git repository (default .) as a site, terminal animation or media file.

  --tui                Play in the terminal (Space, arrows, S, M, T, I, R, Q)
  --cast FILE          Save a silent 80×24 asciinema .cast recording
                       Terminal themes: classic, sunflower, rings, galaxy, helix
                       Isometric themes: ${isometric.join(", ")}
  --angle N            Isometric camera angle: 0, 90, 180 or 270
  --ui                 Open the browser app for public GitHub HTTPS or SSH links
  -o, --out DIR        New output directory (default git-bloom-site)
  --ref REV            Revision to visualize (default HEAD)
  --since DATE         First UTC day to include (YYYY-MM-DD)
  --until DATE         Last UTC day to include (YYYY-MM-DD)
  --last Nd            Last N UTC days including today, e.g. 30d
  --from REV           Start at this commit in topological order (inclusive)
  --to REV             End revision, an alternative to --ref
  --path GLOB          Include a repository-relative path or Git glob (repeatable)
  --exclude GLOB       Exclude a path or Git glob (repeatable)
  --speed N            Initial site or TUI speed: 0.25, 0.5, 1, 2, 4
  --milestones MODE    auto (default), tags, none or a JSON file of {ref,label}
  --mode files|extensions   Count files or Raycast extension manifests
  --theme NAME         Web and media: ${Object.keys(themes).join(", ")}
  --title TEXT         Heading (default repository folder name)
  --font FILE          Copy your licensed WOFF2 webfont into the output
  --mp4 FILE           Export a movie with Chrome
  --webp FILE          Export a silent animated WebP loop at 12 fps
  --png FILE           Export a still of the completed graph
  --transparent        Remove the background from --png
  --wallpaper FILE     Save a static .png or silent looping .mp4 (3840x2160)
  --motion NAME        Live wallpaper: drift (default) or orbit
  --size WIDTHxHEIGHT  Wallpaper pixels, up to 16 MP. Use even sides for MP4
  --background COLOR   Solid #RRGGBB or gradient:#RRGGBB fading to theme
  --zoom N             Scale in percent (40–240)
  --horizontal N       Horizontal offset in percent (-50 to 50)
  --vertical N         Vertical offset in percent (-50 to 50)
  --rotate N           Graph rotation in degrees (-180 to 180)
  --hue N              Hue shift in degrees (-180 to 180)
  --glow N             Glow strength (0–100)
  --moment N           History position in percent (1–100)
  --shape NAME         portrait, square or landscape
  --duration N         11, 22 or 44 seconds (live defaults to 11, others 44)
  --sound NAME         classic, sonnet, lofi or ambient
  --intro TEXT         Opening title for 1.5 seconds
  --outro TEXT         Closing title for 1.5 seconds
  --no-labels          Hide the title and counts on the graph
  --silent             Omit the soundtrack from the movie
  --serve              Start a loopback preview until Ctrl+C
  --json               Print a machine-readable summary
  -h, --help           Show this help
  -v, --version        Show package version

Examples
  git-bloom . --tui
  git-bloom . --cast history.cast --theme rings --duration 11
  git-bloom . -o ./history --serve
  git-bloom . --theme loops --mp4 loops.mp4
  git-bloom . --theme crystal --wallpaper live.mp4 --motion orbit
  python3 -m http.server 8080 --bind 127.0.0.1 -d ./history`;
let temp, server;
async function withProgress(options, label, work) {
  if (
    options.json ||
    !process.stdout.isTTY ||
    !process.stderr.isTTY ||
    process.env.TERM === "dumb" ||
    process.env.CI ||
    process.env.NO_COLOR
  )
    return work();
  const frames = "⠁⠃⠇⡇⣇⣧⣷⣿⣾⣼⣸⢸⠸⠰⠠";
  let index = 0;
  function tick() {
    if (process.stderr.columns > label.length + 4)
      process.stderr.write(
        "\r\x1b[38;5;202m" +
          frames[index++ % frames.length] +
          "\x1b[0m " +
          label,
      );
  }
  tick();
  const timer = setInterval(tick, 75);
  try {
    return await work();
  } finally {
    clearInterval(timer);
    process.stderr.write("\r\x1b[2K");
  }
}
async function main() {
  const {
    values: v,
    positionals,
    tokens,
  } = parseArgs({
    allowPositionals: true,
    tokens: true,
    options: {
      ...Object.fromEntries(
        ["since", "until", "last", "from", "to", "speed", "milestones"].map(
          (key) => [key, { type: "string" }],
        ),
      ),
      path: { type: "string", multiple: true },
      exclude: { type: "string", multiple: true },
      angle: { type: "string" },
      tui: { type: "boolean" },
      cast: { type: "string" },
      ui: { type: "boolean" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
      png: { type: "string" },
      webp: { type: "string" },
      transparent: { type: "boolean" },
      wallpaper: { type: "string" },
      motion: { type: "string" },
      size: { type: "string" },
      background: { type: "string" },
      ...Object.fromEntries(
        Object.keys(ranges).map((key) => [key, { type: "string" }]),
      ),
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
  if (
    v.to !== undefined &&
    tokens.some((t) => t.kind === "option" && t.name === "ref")
  )
    throw Error("Choose --to or --ref.");
  if (v.speed !== undefined && !speeds.includes(Number(v.speed)))
    throw Error("Use --speed 0.25, 0.5, 1, 2 or 4.");
  const inTerminal = v.tui || v.cast !== undefined;
  if (
    v.angle !== undefined &&
    (!inTerminal ||
      !isometric.includes(v.theme) ||
      !["0", "90", "180", "270"].includes(v.angle))
  )
    throw Error(
      "Use --angle 0, 90, 180 or 270 with an isometric terminal theme.",
    );
  if (!inTerminal && !Object.hasOwn(themes, v.theme))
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
  if (
    [v.mp4, v.png, v.webp, v.wallpaper].filter((x) => x !== undefined).length >
    1
  )
    throw Error("Choose one of --mp4, --png, --webp or --wallpaper.");
  if (v.transparent && !v.png) throw Error("--transparent requires --png.");
  if (v.webp !== undefined && !/\.webp$/i.test(v.webp))
    throw Error("Use a .webp filename.");
  if (v.webp && v.sound)
    throw Error("Animated WebP is silent. Use --mp4 for a soundtrack.");
  const target = v.mp4 ?? v.png ?? v.webp ?? v.wallpaper;
  if (v.speed !== undefined && (v.cast || (target && !v.serve && !v.out)))
    throw Error(
      "--speed controls site and TUI playback. Use --duration for recordings.",
    );
  const live = /\.mp4$/i.test(v.wallpaper ?? "");
  if (
    v.motion !== undefined &&
    (!live || !["drift", "orbit"].includes(v.motion))
  )
    throw Error("Use --motion drift or orbit with --wallpaper FILE.mp4.");
  if (live) {
    if (v.sound !== undefined)
      throw Error("Live wallpapers are silent. Use --mp4 for a soundtrack.");
    if (!tokens.some((t) => t.kind === "option" && t.name === "duration"))
      v.duration = "11";
  }
  if (v.wallpaper !== undefined) {
    if (tokens.some((t) => t.kind === "option" && t.name === "shape"))
      throw Error("Use --size instead of --shape for wallpaper.");
    const dims = dimensions(v.size ?? "3840x2160");
    if (!dims)
      throw Error(
        "Invalid --size. Use WIDTHxHEIGHT, 320–7680 pixels per side, up to 16 MP.",
      );
    if (
      v.background !== undefined &&
      !/^(gradient:)?#[a-fA-F0-9]{6}$/.test(v.background)
    )
      throw Error("Use #RRGGBB or gradient:#RRGGBB for --background.");
    if (live && dims.some((n) => n % 2))
      throw Error("Live wallpaper MP4 needs even dimensions.");
    for (const [key, [, min, max]] of Object.entries(ranges)) {
      if (
        v[key] !== undefined &&
        (!/^-?\d+$/.test(v[key]) || +v[key] < min || +v[key] > max)
      )
        throw Error(
          "Use an integer from " + min + " to " + max + " for --" + key + ".",
        );
    }
  } else if (
    ["size", "background", ...Object.keys(ranges)].some(
      (key) => v[key] !== undefined,
    )
  ) {
    throw Error("Wallpaper settings require --wallpaper.");
  }
  if (
    target !== undefined &&
    !v.webp &&
    !(v.mp4 !== undefined || live ? /\.mp4$/i : /\.png$/i).test(target)
  )
    throw Error("Use a matching .mp4 or .png filename.");
  if (
    !["portrait", "square", "landscape"].includes(v.shape) ||
    !["44", "22", "11"].includes(v.duration)
  )
    throw Error("Invalid shape or duration. See --help.");
  if (target && existsSync(target))
    throw Error("Export already exists. Pick another filename.");
  const terminal = inTerminal ? await import("./terminal.js") : null;
  if (terminal) {
    const incompatible = tokens.find(
      (t) =>
        t.kind === "option" &&
        [
          "serve",
          "out",
          "mp4",
          "png",
          "webp",
          "wallpaper",
          "font",
          "shape",
          "sound",
          "intro",
          "outro",
        ].includes(t.name),
    );
    if (incompatible)
      throw Error(
        "Terminal mode does not support --" + incompatible.name + ".",
      );
    if (v.tui && (v.json || v.cast !== undefined))
      throw Error(
        "Use --tui for playback or --cast FILE for export. Only --cast supports --json.",
      );
    if (
      v.tui &&
      (!process.stdin.isTTY ||
        !process.stdout.isTTY ||
        process.env.TERM === "dumb")
    )
      throw Error(
        "--tui requires an interactive terminal. Use --cast history.cast instead.",
      );
    if (v.cast !== undefined && !/\.cast$/i.test(v.cast))
      throw Error("Use a .cast filename.");
    if (v.cast && existsSync(v.cast))
      throw Error("Export already exists. Pick another filename.");
    const { views } = terminal;
    if (!views.includes(v.theme))
      throw Error("Terminal themes: " + views.join(", ") + ".");
  }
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
  const data = await withProgress(v, "Reading Git history…", () =>
    history(repo, v.ref, v.mode, v),
  );
  const { frames, branches, seed, milestones, ...summary } = data;
  if (summary.shallow && !v.json)
    console.error(
      "Shallow checkout detected. Only reachable local history is included.",
    );
  if (terminal) {
    const { play, recordCast } = terminal;
    const options = { ...v, title: v.title || basename(repo) };
    if (v.tui) return play(data, options);
    const cast = resolve(v.cast);
    await withProgress(v, "Drawing terminal frames…", () =>
      recordCast(cast, data, options),
    );
    console.log(v.json ? JSON.stringify({ ...summary, cast }) : cast);
    return;
  }
  const read = (name) => readFileSync(join(assets, name), "utf8");
  const write = (name, data) =>
    writeFileSync(join(out, name), data, { flag: "wx" });
  mkdirSync(out);
  for (const name of [
    "segments.css",
    "theme.css",
    "themes.js",
    "movie.js",
    "webp.js",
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
    "history-options.js",
    "score.js",
    "sonnet.js",
    "wallpaper.js",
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
      speed: Number(v.speed ?? 1),
      milestones,
      mode: v.mode,
      title: v.title || basename(repo),
      normalized: true,
    }),
  );

  if (v.serve || target) server = await preview(out, { font });
  if (target) {
    const { video } = await import("./video.js");
    await withProgress(
      v,
      live
        ? "Rendering live wallpaper…"
        : v.webp
          ? "Rendering animated WebP…"
          : v.mp4
            ? "Rendering MP4…"
            : "Rendering PNG…",
      () => video(server.url, resolve(target), v),
    );
  }
  const result = {
    ...summary,
    out: temp ? undefined : out,
    png: v.png && resolve(v.png),
    webp: v.webp && resolve(v.webp),
    wallpaper: v.wallpaper && resolve(v.wallpaper),
    mp4: v.mp4 && resolve(v.mp4),
    url: v.serve ? server.url : undefined,
  };
  if (!v.serve) server?.close();
  console.log(
    v.json
      ? JSON.stringify(result)
      : [
          result.out,
          result.mp4,
          result.png,
          result.webp,
          result.wallpaper,
          result.url,
        ]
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
