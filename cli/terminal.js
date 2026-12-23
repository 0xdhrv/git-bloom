import { speeds, currentMilestone } from "../dist/history-options.js";
import { setImmediate } from "node:timers/promises";
import { openSync, writeFileSync, closeSync, unlinkSync } from "node:fs";
import {
  bindTerminal,
  colorDepthOf,
  createCanvas,
  createCells,
  createRenderer,
  createStyles,
  drawCanvas,
  truncate,
  widthOf,
  write,
} from "./tui-sdk.js";

import { drawFilaments, illuminate } from "./filaments.js";
import { drawIsometric, isometric } from "./isometric.js";

export const views = [
  "classic",
  "sunflower",
  "rings",
  "galaxy",
  "helix",
  ...isometric,
];
const accent = "#ff6900";
const clamp = (value) => Math.min(1, Math.max(0, value));

// Map a file's birth to the same calendar/commit clock used by the player.
function strands({ branches, frames }) {
  let cursor = 0;
  return branches.map(([start, end, angle, r, bend, slope, ...rgb]) => {
    while (frames[cursor][1] < start) cursor++;
    const color = rgb.reduce(
      (n, c) => n * 256 + Math.round(255 * c ** 0.65),
      0,
    );
    return {
      end,
      angle,
      bend,
      slope,
      color,
      radius: r / 7200,
      born: cursor / (frames.length - 1),
      growth: 0,
    };
  });
}

export function createScene(data, options, colors) {
  const files = strands(data);
  // Use a stable scale across frames so existing buildings never shrink
  // merely because a new, taller building appeared.
  const side = Math.min(7, Math.max(3, Math.ceil(Math.sqrt(files.length / 2))));
  const plots = new Float64Array(side * side);
  for (const f of files) {
    f.plot =
      Math.floor(Math.abs(f.bend * 12731 + f.slope * 7919 + f.radius * 1543)) %
      plots.length;
    plots[f.plot]++;
  }
  const maxLoad = Math.max(1, ...plots);
  const dots = createCanvas("braille");
  const blocks = createCanvas("blocks");
  const styles = createStyles();
  const renderer = createRenderer(styles, { colors });
  const heading = styles.style({ bold: true, fg: accent });
  const muted = styles.style({ dim: true });
  const title =
    options.title.replace(/[\p{Cc}\p{Cf}]/gu, " ").trim() || "Git Bloom";
  const { frames, total, mode } = data;
  const bins = Array.from(
    { length: 160 },
    (_, i) => frames[Math.floor((i * (frames.length - 1)) / 159)][1],
  );
  return function draw(
    columns,
    rows,
    progress,
    theme,
    paused = false,
    live = false,
    angle = Number(options.angle ?? 0),
    rate = 1,
  ) {
    const cells = createCells(columns, rows);
    const label = (x, y, value, style) =>
      write(cells, x, y, truncate(value, columns - x - 1), style);
    if (columns < 32 || rows < 12) {
      label(0, 0, "Resize to at least 32 × 12");
      return renderer.render(cells);
    }
    const margin = columns >= 60 ? 3 : 1;
    const width = columns - 2 * margin;
    const height = rows - 7;
    const clock = clamp(progress / 0.94);
    const [stamp, commits, items] =
      frames[Math.floor(clock * (frames.length - 1))];
    const date = new Date(stamp * 1000).toISOString().slice(0, 10);
    const seed = ((data.seed % 360) * Math.PI) / 180;
    const frame = clock * (frames.length - 1);
    let onset = Math.floor(frame);
    while (onset > 0 && frames[onset - 1][1] === commits) onset--;
    const pulse = Math.exp(
      -36 * (progress - (0.94 * onset) / (frames.length - 1)),
    );
    const iso = isometric.includes(theme);
    const canvas = iso && colors !== "none" && height >= 13 ? blocks : dots;
    canvas.resize(width, height);
    const active = [];
    if (iso) plots.fill(0);
    for (const f of files) {
      if (f.born > clock) break;
      if (commits >= f.end) continue;
      // Stagger plots created by a bulk import without delaying the final frame.
      const delay =
        (1 - f.born) * 0.14 * (iso ? f.plot / plots.length : f.radius);
      const age = clamp((progress - 0.94 * f.born - delay) / 0.06);
      f.growth = 1 - (1 - age) ** 3;
      if (iso) plots[f.plot] += f.growth;
      active.push(f);
    }
    const area = { x: margin, y: 2, columns: width, rows: height };
    if (active.length) {
      if (iso)
        drawIsometric(
          canvas,
          theme,
          plots,
          side,
          maxLoad,
          angle,
          progress,
          pulse,
        );
      else drawFilaments(canvas, theme, active, progress, seed, pulse);
      drawCanvas({ cells, styles }, area, canvas);
      if (!iso && colors === "truecolor") illuminate(cells, styles, area);
    }
    if (!options["no-labels"]) {
      const name =
        theme[0].toUpperCase() +
        theme.slice(1) +
        (iso ? " · " + angle + "°" : "");
      label(margin, 0, "✳ Git Bloom", heading);
      label(columns - margin - name.length, 0, name, muted);
      if (width >= 40)
        label(margin + 13, 0, truncate(title, width - name.length - 15));
      const mark = currentMilestone(data.milestones ?? [], Math.floor(frame));
      if (mark)
        label(margin, 1, mark.replace(/[\p{Cc}\p{Cf}]/gu, " "), heading);
      const counts = commits + "/" + total + " commits · " + items + " " + mode;
      const fits = widthOf(counts) + 12 <= width;
      if (fits) label(margin, rows - 4, date);
      label(
        fits ? columns - margin - widthOf(counts) : margin,
        rows - 4,
        counts,
      );
    }
    const bars = Array.from({ length: width }, (_, i) => {
      const at = Math.floor((i * 159) / width);
      const delta = bins[Math.ceil(((i + 1) * 159) / width)] - bins[at];
      return "▁▂▃▄▅▆▇█"[
        Math.min(7, Math.ceil(3 * Math.sqrt((delta * width) / total)))
      ];
    }).join("");
    const played = Math.round(width * progress);
    write(cells, margin, rows - 3, bars.slice(0, played), heading);
    write(cells, margin + played, rows - 3, bars.slice(played), muted);
    if (live) {
      label(
        margin,
        rows - 2,
        "S " + rate + "×" + (data.milestones?.length ? "   M milestone" : ""),
        muted,
      );
      const action = progress === 1 ? "replay" : paused ? "resume" : "pause";
      label(
        margin,
        rows - 1,
        width < (iso ? 62 : 50)
          ? "Space " + action + "  ← →  T I " + (iso ? "R " : "") + "Q"
          : "Space " +
              action +
              "   ← → seek   T theme   I iso" +
              (iso ? "   R rotate" : "") +
              "   Q quit",
        muted,
      );
    }
    return renderer.render(cells);
  };
}

// An asciicast contains only generated output events, never keystrokes. Opt-in milestone labels are visible.
export async function recordCast(path, data, options) {
  const width = 80,
    height = 24,
    duration = Number(options.duration);
  const draw = createScene(data, options, "truecolor");
  const fd = openSync(path, "wx");
  const emit = (value) => writeFileSync(fd, JSON.stringify(value) + "\n");
  try {
    emit({
      version: 2,
      width,
      height,
      duration,
      env: { TERM: "xterm-256color" },
    });
    const ticks = duration * 15;
    for (let i = 0; i <= ticks; i++) {
      if (i % 15 === 0) await setImmediate();
      const bytes = draw(width, height, i / ticks, options.theme);
      emit([
        +(i / 15).toFixed(4),
        "o",
        Buffer.from(bytes).toString() + (i === ticks ? "\x1b[0m\x1b[?25h" : ""),
      ]);
    }
  } catch (error) {
    unlinkSync(path);
    throw error;
  } finally {
    closeSync(fd);
  }
}

export function play(data, options) {
  let draw = createScene(data, options, colorDepthOf(process.env));
  let progress = 0,
    paused = false,
    rate = Number(options.speed ?? 1),
    theme = options.theme,
    angle = Number(options.angle ?? 0),
    last = performance.now();
  return new Promise((resolve, reject) => {
    let timer;
    const term = bindTerminal({
      onResize: render,
      onResume() {
        draw = createScene(data, options, colorDepthOf(process.env));
        last = performance.now();
        render();
      },
      onKey(key) {
        if (key.event === "release" || key.name === "paste") return;
        if (
          key.base === "q" ||
          key.name === "escape" ||
          (key.ctrl && key.base === "c")
        )
          return finish();
        if (key.base === "space") {
          if (progress === 1) {
            progress = 0;
            paused = false;
          } else paused = !paused;
        }
        if (key.base === "s")
          rate = speeds[(speeds.indexOf(rate) + 1) % speeds.length];
        if (key.base === "m" && data.milestones?.length) {
          const next =
            data.milestones.find(
              (m) =>
                m.frame > (progress / 0.94) * (data.frames.length - 1) + 1e-6,
            ) ?? data.milestones[0];
          progress = (0.94 * next.frame) / (data.frames.length - 1) + 1e-10;
          paused = true;
        }
        if (key.base === "t")
          theme = views[(views.indexOf(theme) + 1) % views.length];
        if (key.base === "i")
          theme = isometric[(isometric.indexOf(theme) + 1) % isometric.length];
        if (key.base === "r" && isometric.includes(theme))
          angle = (angle + 90) % 360;
        if (key.name === "right" || key.name === "left")
          progress = clamp(progress + (key.name === "right" ? 0.05 : -0.05));
        last = performance.now();
        render();
      },
    });
    function finish(error) {
      clearTimeout(timer);
      term.restore();
      if (error) reject(error);
      else resolve();
    }
    function render() {
      clearTimeout(timer);
      try {
        const now = performance.now();
        if (!paused)
          progress = clamp(
            progress +
              ((now - last) * rate) / (1000 * Number(options.duration)),
          );
        last = now;
        term.write(
          draw(
            term.columns,
            term.rows,
            progress,
            theme,
            paused,
            true,
            angle,
            rate,
          ),
        );
        if (!paused && progress < 1) timer = setTimeout(render, 1000 / 24);
      } catch (error) {
        finish(error);
      }
    }
    render();
  });
}
