import { speeds, milestones, currentMilestone } from "./history-options.js";
import { wallpaperEditor } from "./wallpaper.js";
import { fractal } from "./fractals.js";
import { scene, sizes } from "./movie.js";
import { score, styles } from "./score.js";
import { activity } from "./rhythm.js";
import { themes, drawPattern } from "./themes.js";
import { TextMorph } from "./torph.mjs";
const $ = (s) => document.querySelector(s);
const canvas = $("canvas"),
  ctx = canvas.getContext("2d"),
  slider = $("input"),
  play = $("#play"),
  sound = $("#sound");
const embedded =
  window.parent !== window && /\/player(?:\.html)?$/.test(location.pathname);
if (
  !embedded &&
  /\/player(?:\.html)?$/.test(location.pathname) &&
  !document.body.hasAttribute("data-site")
)
  location.replace("./" + location.search);
const source = embedded
  ? await new Promise((resolve) => {
      const receive = (e) => {
        if (
          e.origin !== location.origin ||
          e.source !== parent ||
          !e.data?.bloom
        )
          return;
        window.removeEventListener("message", receive);
        resolve(e.data.bloom);
      };
      window.addEventListener("message", receive);
      parent.postMessage("ready", location.origin);
    })
  : await fetch("history.json").then((r) => r.json());
const { frames, branches, normalized } = source;
if (source.title) $("h1").textContent = source.title;
$("#opening").placeholder = source.title || "Repository name";
if (embedded) {
  window.addEventListener("message", (e) => {
    if (e.origin !== location.origin || e.source !== parent) return;
    if (typeof e.data?.title !== "string") return;
    $("h1").textContent = $("#opening").placeholder = e.data.title;
  });
}
$("#unit").textContent = source.mode || "files";
if (embedded) document.body.classList.add("embedded");
const { sin, cos, exp, min, max, PI } = Math;
const smooth = (x) => {
  x = min(1, max(0, x));
  return x * x * (3 - 2 * x);
};
const unit = normalized ? 24870 / frames.at(-1)[1] : 1;
const heightOf = (i) => i * unit + 165 * Math.log1p((i * unit) / 9);
function axis(y) {
  const a = y * 0.00098 + 1.55 * Math.log1p(y / 125);
  const r =
    12 +
    65 * (1 - exp(-y / 55)) * exp(-y / 550) +
    390 * (1 - exp(-y / 2800)) +
    115 * sin(0.0014 * y);
  return [r * sin(a), r * cos(a)];
}
let cursor = 0;
const strands = branches.map(([start, end, a, r, bend, slope, ...color]) => {
  while (frames[cursor][1] < start) cursor++;
  const y = heightOf(start),
    [x, z] = axis(y);
  return {
    start,
    end,
    a,
    r,
    bend,
    slope,
    x,
    y,
    z,
    born: cursor / 30,
    color:
      "rgb(" + color.map((v) => Math.round(255 * v ** 0.65)).join(",") + ")",
  };
});
const dates = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  day: "2-digit",
  month: "short",
  year: "numeric",
});
const total = frames.at(-1)[1];
function commitLabel(n) {
  const value = source.total
    ? 1 + Math.round(((source.total - 1) * (n - 1)) / Math.max(1, total - 1))
    : n;
  return (
    (source.total && n !== total && n !== 1 ? "≈" : "") +
    value.toLocaleString("en-US")
  );
}
let w,
  h,
  rotation = 0,
  drag,
  playing = false,
  frame = 1320,
  base = 0,
  startFrame = 0,
  request;
await document.fonts.ready;
const fields = ["time", "#commits", "#extensions"].map(
  (selector) =>
    new TextMorph({
      element: $(selector),
      duration: 145,
      respectReducedMotion: true,
    }),
);
const histogram = $(".activity");
const bars = activity(frames, 79);
for (const value of [...bars, ...Array(9).fill(0)]) {
  const bar = document.createElement("i");
  bar.style.height = 2 + 18 * value ** 3 + "px";
  histogram.append(bar);
}
const speed = $("#speed"),
  milestone = $("#milestone");
const marks = source.milestones ?? milestones(frames, source.total ?? total);
for (const rate of speeds) speed.add(new Option(rate + "×", String(rate)));
speed.value = String(source.speed ?? 1);
speed.onchange = () => {
  if (playing) setPlaying(true);
  if (embedded)
    parent.postMessage({ speed: Number(speed.value) }, location.origin);
};
milestone.hidden = !marks.length;
for (const mark of marks) {
  milestone.add(new Option(mark.label, String(mark.frame)));
  const tick = document.createElement("span");
  tick.className = "marker";
  tick.style.left = (100 * mark.frame) / 1320 + "%";
  $(".track").append(tick);
}
milestone.onchange = () => {
  frame = +milestone.value;
  milestone.selectedIndex = 0;
  setPlaying(false);
};
let lastUpdate = -Infinity,
  played = 0;
function render() {
  const [stamp, n, num] = frames[min(frames.length - 1, frame)];
  const date = dates.format(stamp * 1000);
  // Let each transition settle while the graph continues at 30 fps.
  if (
    !playing ||
    frame === 0 ||
    frame === frames.length - 1 ||
    frame - lastUpdate >= 6
  ) {
    fields[0].update(date);
    fields[1].update(commitLabel(n));
    fields[2].update(num.toLocaleString("en-US"));
    lastUpdate = frame;
  }
  const label = currentMilestone(marks, frame);
  if ($("#annotation").textContent !== label)
    $("#annotation").textContent = label;
  slider.value = frame;
  slider.setAttribute(
    "aria-valuetext",
    date + ", " + commitLabel(n) + (n === 1 ? " commit" : " commits"),
  );
  const target = Math.round((frame * histogram.children.length) / 1320);
  while (played < target) histogram.children[played++].classList.add("played");
  while (played > target)
    histogram.children[--played].classList.remove("played");
  draw(ctx, w, h, frame, selectedTheme, rotation);
}
let pattern;
function draw(ctx, w, h, frame, theme, rotation, cycle = 0) {
  const n = frames[min(frames.length - 1, frame)][1];
  const t = frame / 30,
    full = smooth((t - 36) / 7.8),
    top = heightOf(n);
  const angle = 0.46 * t + 0.65 * sin(0.46 * t) + 2 * full + rotation;
  const tilt =
    0.12 * sin(0.65 * t + cycle) +
    smooth((t - 11) / 8) * (0.58 * sin(0.43 * t) + 0.35) * (1 - full);
  const compact = total < 100;
  const center = compact
    ? (top + heightOf(1)) / 2
    : top * (0.55 + smooth((t - 7) / 14) * 0.35 * (1 - full) - 0.05 * full);
  const [cx, cz] = axis(center);
  const scale = compact
    ? min((h * 0.61) / (top - heightOf(1) + 9500), (w * 0.9) / 11500)
    : (((1 - full) * 1100) / (135 + top ** 0.87 * 1.66) +
        (full * 1580) / heightOf(total)) *
      min(h / (w < 650 ? 2380 : 2250), w / 1040);
  const ca = cos(angle),
    sa = sin(angle),
    ct = cos(tilt),
    st = sin(tilt);
  const mobile = w < 650,
    midY = h * (mobile ? 0.451 : 0.443),
    midX = w * 0.5;
  const ink = theme === "ink",
    pixel = theme === "pixelated",
    loops = theme === "loops",
    stars = theme === "stars";
  ctx.clearRect(0, 0, w, h);
  if (pattern) {
    const elapsed = min(1, frame / (frames.length - 1));
    const commits = total === 1 ? elapsed : (n - 1) / (total - 1);
    return pattern(
      ctx,
      w,
      h,
      0.33 * elapsed + 0.67 * commits,
      t,
      rotation,
      cycle,
    );
  }
  if (theme === "sunflower" || theme === "rings" || theme === "helix")
    return drawPattern(ctx, theme, strands, n, t, rotation, w, h, cycle);
  ctx.globalCompositeOperation = ink ? "source-over" : "lighter";
  let px, py;
  function project(x, y, z) {
    x -= cx * 0.7;
    z -= cz * 0.7;
    const depth = z * ca - x * sa,
      dy = center - y;
    const zoom =
      scale / max(0.55, 1 + ((depth * ct - dy * st) * scale) / (h * 2.15));
    px = midX + (x * ca + z * sa) * zoom;
    py = midY + (dy * ct + depth * st) * zoom;
  }
  ctx.globalAlpha = 0.8;
  ctx.strokeStyle = ink ? "#312a25" : "#dce5fc";
  ctx.lineWidth = pixel ? 4 : 1;
  ctx.beginPath();
  for (let i = 1; i <= n; i += max(1, Math.floor(n / 1600))) {
    const y = heightOf(i),
      [x, z] = axis(y);
    project(x, y, z);
    ctx.lineTo(px, py);
    if (n < 200) {
      ctx.fillStyle = ink ? "#312a25" : "white";
      const size = 1 + 6 / (1 + n / 15);
      ctx.fillRect(px - size / 2, py - size / 2, size, size);
    }
  }
  ctx.stroke();
  ctx.lineWidth = pixel ? 3 : strands.length < 100 ? 1.5 : ink ? 0.65 : 0.8;
  for (const s of strands) {
    if (s.start > n) break;
    if (s.end <= n) continue;
    const age = t - s.born,
      growth = smooth(age / 0.46);
    const twist = s.bend + 0.16 * sin(t * 1.3 + 2 * cycle + s.y * 0.001),
      phase = s.y * 0.001 + t * 0.37 + cycle;
    ctx.strokeStyle = ink
      ? "#32261d"
      : theme === "ember"
        ? "#ff6426"
        : theme === "aurora"
          ? sin(s.y / 1200) > 0
            ? "#32eebe"
            : "#826dff"
          : s.color;
    ctx.globalAlpha = min(
      1,
      (0.165 + 95 / (n + 250)) * (1 + 4 * exp(-age / 0.24)),
    );
    if (theme === "orbit") {
      const a = s.a + t * 0.3 + cycle + s.y * 0.0006;
      ctx.globalAlpha *= 0.58;
      ctx.beginPath();
      for (let j = 0; j <= 24; j++) {
        const u = ((2 * PI * j) / 24) * growth;
        project(
          s.x + s.r * 0.82 * cos(u + a),
          s.y + s.r * 0.3 * sin(u),
          s.z + s.r * 0.82 * sin(u + a),
        );
        ctx.lineTo(px, py);
      }
      ctx.stroke();
      continue;
    }
    if (theme === "ember") {
      const f =
        growth * (0.35 + 0.65 * (0.5 + 0.5 * sin(t * 1.8 + 3 * cycle + s.y)));
      const a = s.a + sin(t + cycle + s.y) * 0.24;
      project(
        s.x + s.r * f * cos(a),
        s.y + s.r * f * f,
        s.z + s.r * f * sin(a),
      );
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = sin(s.y) > 0.6 ? "#ffda74" : "#ff5420";
      ctx.fillRect(px, py, 1.6, 2.5 + 3 * f);
      continue;
    }
    if (stars || pixel) {
      // Sample the growing strand on a discrete grid or draw just its star.
      const steps = pixel ? 12 : 1;
      ctx.fillStyle = s.color;
      ctx.globalAlpha = pixel ? min(0.7, 0.105 + 100 / n) : 0.9;
      for (let j = 1; j <= steps; j++) {
        const f = (growth * j) / steps,
          theta = s.a + f * twist + f * f * 0.28;
        project(
          s.x + s.r * f * cos(theta),
          s.y + s.r * f * s.slope,
          s.z + s.r * f * sin(theta),
        );
        if (pixel)
          ctx.fillRect(Math.floor(px / 4) * 4, Math.floor(py / 4) * 4, 4, 4);
        else {
          const size = 1.3 + 1.2 * (0.5 + 0.5 * sin(t * 2 + 3 * cycle + s.y));
          ctx.beginPath();
          ctx.arc(px, py, size / 2, 0, 2 * PI);
          ctx.fill();
          if (size > 2.3) {
            ctx.globalAlpha = 0.12;
            ctx.beginPath();
            ctx.arc(px, py, size * 1.6, 0, 2 * PI);
            ctx.fill();
          }
        }
      }
      continue;
    }
    if (loops) ctx.globalAlpha *= 0.52;
    if (ink) ctx.globalAlpha *= 0.82;
    if (strands.length < 100) ctx.globalAlpha = 0.85;
    ctx.beginPath();
    const jump = loops ? Math.abs(sin(t * 3.4 + 2 * cycle + s.y * 0.0007)) : 0;
    for (let j = 0; j <= 16; j++) {
      const f = (j / 16) * growth;
      const theta =
        s.a +
        f * twist +
        f * f * 0.28 +
        (theme === "aurora"
          ? sin(f * 6 + t + 2 * cycle + s.y * 0.001) * 0.7
          : 0);
      const length = s.r * (loops ? sin(PI * f) ** 2 : f);
      const lift =
        theme === "aurora"
          ? f * (0.9 + 0.38 * sin(7 * f + t + 2 * cycle + s.y * 0.001))
          : loops
            ? 0.37 * sin(2 * PI * f) + 0.55 * jump * sin(PI * f) ** 2
            : f * (s.slope * f + 0.21 * sin(PI * f + phase));
      project(
        s.x + length * cos(theta),
        s.y + s.r * lift,
        s.z + length * sin(theta),
      );
      ctx.lineTo(px, py);
    }
    ctx.stroke();
    if (age < 0.32) {
      ctx.fillStyle = ink ? "#312a25" : "white";
      ctx.globalAlpha = 0.86;
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }
  }
}
function resize() {
  w = innerWidth;
  h = innerHeight;
  const ratio = selectedTheme === "pixelated" ? 0.25 : min(devicePixelRatio, 2);
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  canvas.style.width = w + "px";
  canvas.style.height = h + "px";
  ctx.scale(canvas.width / w, canvas.height / h);
  render();
}
let muted = true,
  context,
  volume,
  voice,
  previewScore,
  generation = 0;
const style = $("#style");
const music = $("#music");
music.add(new Option("None", "none"));
for (const [value, label] of Object.entries(styles)) {
  style.add(new Option(label, value));
  music.add(new Option(label, value));
}
let preferred;
try {
  preferred = localStorage.getItem("bloom-sound");
} catch {}
const initial =
  source.sound || new URL(location.href).searchParams.get("sound") || preferred;
if (Object.hasOwn(styles, initial)) {
  style.value = initial;
  mute(false);
}
style.onchange = () => {
  try {
    localStorage.setItem("bloom-sound", style.value);
  } catch {}
  previewScore = null;
  mute(false);
  if (!playing) setPlaying(true);
};
function soundtrack(duration, choice = style.value) {
  if (duration !== 44 || choice !== style.value)
    return score(frames, source.seed, duration, choice);
  return (previewScore ??= score(frames, source.seed, 44, choice));
}
async function syncAudio() {
  const id = ++generation;
  if (voice) {
    const now = context.currentTime;
    volume.gain.setTargetAtTime(0, now, 0.008);
    voice.stop(now + 0.05);
  }
  voice = null;
  if (!playing || muted) return;
  try {
    context ??= new AudioContext();
    await context.resume();
    const buffer = await soundtrack(44);
    if (id !== generation || frame >= 1320) return;
    voice = context.createBufferSource();
    voice.buffer = buffer;
    voice.playbackRate.value = Number(speed.value);
    volume = context.createGain();
    volume.gain.setValueAtTime(0, context.currentTime);
    volume.gain.linearRampToValueAtTime(1, context.currentTime + 0.02);
    voice.connect(volume).connect(context.destination);
    voice.start(0, frame / 30);
  } catch {
    if (id === generation) {
      mute(true);
      $("output").textContent =
        "Could not start audio. Try enabling sound again.";
    }
  }
}
function setPlaying(value) {
  playing = value;
  cancelAnimationFrame(request);
  if (playing && frame === 1320) frame = 0;
  base = performance.now();
  startFrame = frame;
  play.setAttribute("aria-label", playing ? "Pause history" : "Play history");
  $("#play path").setAttribute(
    "d",
    playing
      ? "M5 3H10V21H5ZM14 3H19V21H14Z"
      : "M5 3Q5 1 7 2L22 11Q23 12 22 13L7 22Q5 23 5 21Z",
  );
  syncAudio();
  if (!playing) render();
  if (playing) {
    render();
    request = requestAnimationFrame(tick);
  }
}
function tick(now) {
  const next = min(
    1320,
    startFrame + Math.floor(max(0, now - base) * 0.03 * Number(speed.value)),
  );
  if (next !== frame) {
    frame = next;
    render();
  }
  if (frame === 1320) setPlaying(false);
  else request = requestAnimationFrame(tick);
}
function mute(value) {
  muted = value;
  if (embedded)
    parent.postMessage(
      { sound: value ? "none" : style.value },
      location.origin,
    );
  sound.setAttribute("aria-label", value ? "Enable sound" : "Mute sound");
  $("#wave").setAttribute(
    "d",
    value ? "M16 10L21 15M16 15L21 10" : "M16 9Q19 12 16 15M19 6Q25 12 19 18",
  );
  syncAudio();
}
play.onclick = () => setPlaying(!playing);
sound.onclick = () => mute(!muted);
slider.oninput = () => {
  frame = +slider.value;
  setPlaying(false);
};
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  drag = e.clientX;
};
canvas.onpointermove = (e) => {
  if (drag === undefined) return;
  rotation += ((e.clientX - drag) * PI * 2) / w;
  drag = e.clientX;
  if (!playing) render();
};
canvas.onlostpointercapture = () => (drag = undefined);
document.onkeydown = (e) => {
  if (
    e.code === "Space" &&
    e.target === document.body &&
    !document.querySelector("dialog[open]")
  ) {
    e.preventDefault();
    play.click();
  }
};
document.onvisibilitychange = () => {
  if (document.hidden) setPlaying(false);
};
window.onresize = resize;
const picker = $("ui-select");
const requested = new URL(location.href).searchParams.get("theme");
for (const [value, label] of Object.entries(themes)) {
  const item = document.createElement("ui-select-item");
  item.setAttribute("value", value);
  item.textContent = label;
  $("ui-select-content").append(item);
}
if (Object.hasOwn(themes, requested))
  picker.setAttribute("default-value", requested);
let selectedTheme = picker.getAttribute("default-value");
await import("./ui.js");
function applyTheme() {
  pattern = ["canopy", "fern", "crystal"].includes(selectedTheme)
    ? fractal(selectedTheme, source.seed, total)
    : null;
  document.documentElement.dataset.theme = selectedTheme;
  resize();
}
picker.addEventListener("valuechange", (e) => {
  selectedTheme = e.detail.value;
  applyTheme();
  const url = new URL(location.href);
  url.searchParams.set("theme", selectedTheme);
  history.replaceState(null, "", url);
  if (embedded) parent.postMessage({ theme: selectedTheme }, location.origin);
});
applyTheme();
play.disabled = false;
if (embedded) parent.postMessage("painted", location.origin);
const save = $("#save"),
  status = $("output"),
  dialog = $("dialog");
let controller;
const intro = $("#intro"),
  outro = $("#outro");
intro.onchange = () => ($("#opening").hidden = !intro.checked);
outro.onchange = () => ($("#closing").hidden = !outro.checked);
$("#closing").placeholder = commitLabel(total) + " commits";
const settings = { format: "mp4", shape: "portrait", length: "44" };
const wallPanel = $("#wall-settings");
const wallpaper = wallpaperEditor(wallPanel, $("#download"), draw);
let resumeWall = false;
function updateExport() {
  const wall = settings.format === "wallpaper";
  wallPanel.hidden = !wall;
  $("#media-settings").hidden = wall;
  $("#video-settings").hidden = settings.format !== "mp4";
  $("#length").hidden = settings.format === "png";
  $("#png-settings").hidden = settings.format !== "png";
  $("#webp-info").hidden = settings.format !== "webp";
  $("#resolution").textContent = sizes[settings.shape].join(" × ");
  $("#download").disabled = false;
  $("#download").textContent = wall
    ? "Save wallpaper"
    : settings.format === "webp"
      ? "Save WebP"
      : "Save " + settings.format.toUpperCase();
  if (wall) {
    resumeWall = playing;
    setPlaying(false);
    wallpaper.open({
      theme: selectedTheme,
      rotation,
      frame,
      bg: getComputedStyle(document.body).backgroundColor,
    });
  } else {
    wallpaper.stop();
    if (!resumeWall) return;
    resumeWall = false;
    setPlaying(true);
  }
}
for (const key of Object.keys(settings)) {
  $("#" + key + " ui-segmented-control").addEventListener(
    "valuechange",
    (e) => {
      settings[key] = e.detail.value;
      updateExport();
    },
  );
}
save.disabled = false;
save.onclick = () => {
  if (controller) {
    controller.abort();
    return;
  }
  music.value = muted ? "none" : style.value;
  if (embedded) parent.postMessage("export-open", location.origin);
  dialog.showModal();
  updateExport();
};
dialog.onclose = () => {
  wallpaper.stop();
  if (resumeWall && !document.hidden) setPlaying(true);
  resumeWall = false;
};
function downloadBlob(blob, name) {
  const link = document.createElement("a");
  link.download = name;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
$("#dismiss").onclick = () => dialog.close();
$("#download").onclick = async () => {
  const { format, shape, length } = settings;
  const wall = format === "wallpaper";
  const track = format === "mp4" ? music.value : "none";
  const transparent = format === "png" && $("#transparent").checked;
  const showLabels = $("#labels").checked;
  const resume = playing || resumeWall;
  resumeWall = false;
  wallpaper.stop();
  dialog.close();
  setPlaying(false);
  const theme = selectedTheme,
    spin = rotation;
  const background = getComputedStyle(document.body).backgroundColor;
  const foreground = getComputedStyle(document.body).color;
  controller = new AbortController();
  save.textContent = "Cancel";
  save.setAttribute("aria-busy", "true");
  speed.disabled =
    milestone.disabled =
    style.disabled =
    picker.disabled =
    play.disabled =
    slider.disabled =
    sound.disabled =
      true;
  status.removeAttribute("data-error");
  status.textContent = wall
    ? "Rendering wallpaper…"
    : format === "png"
      ? "Rendering image…"
      : format === "webp"
        ? "Rendering WebP…"
        : track !== "none"
          ? "Composing music…"
          : "Preparing video…";
  try {
    if (wall) {
      const blob = await wallpaper.export(
        controller.signal,
        (p) => (status.textContent = "Rendering loop · " + p + "%"),
      );
      controller.signal.throwIfAborted();
      status.textContent = "";
      downloadBlob(
        blob,
        "git-bloom-" +
          theme +
          "-wallpaper." +
          (blob.type === "video/mp4" ? "mp4" : "png"),
      );
      return;
    }
    const output = document.createElement("canvas"),
      layer = document.createElement("canvas");
    const [width, height] = sizes[shape];
    output.width = width;
    output.height = height;
    const ratio = theme === "pixelated" ? 0.25 : 1;
    layer.width = width * ratio;
    layer.height = height * ratio;
    const c = output.getContext("2d", { alpha: transparent }),
      graph = layer.getContext("2d");
    graph.scale(ratio, ratio);
    c.imageSmoothingEnabled = false;
    c.font = (height < 900 ? 18 : 23) + "px OpenMono, monospace";
    const fade = c.createLinearGradient(0, 0, 0, height);
    for (const [stop, alpha] of [
      [0, 1],
      [0.05, 1],
      [0.12, 0],
      [0.81, 0],
      [0.91, 1],
      [1, 1],
    ]) {
      c.fillStyle = background;
      fade.addColorStop(stop, c.fillStyle + (alpha ? "ff" : "00"));
    }
    function paint(input) {
      const {
        frame: i,
        opacity,
        ending,
      } = format !== "mp4"
        ? { frame: input, opacity: 0 }
        : scene(input, Number(length), intro.checked, outro.checked);
      draw(graph, width, height, i, theme, spin);
      if (!transparent) {
        c.fillStyle = background;
        c.fillRect(0, 0, width, height);
      }
      c.drawImage(layer, 0, 0, width, height);
      if (opacity) {
        c.save();
        c.globalAlpha = opacity * 0.92;
        c.fillStyle = background;
        c.fillRect(0, 0, width, height);
        c.globalAlpha = opacity;
        c.textAlign = "center";
        c.fillStyle = foreground;
        const caption = ending ? $("#closing") : $("#opening");
        c.font =
          "600 " +
          Math.round(Math.min(width, height) * 0.06) +
          "px Inter, sans-serif";
        c.fillText(
          caption.value.trim() || caption.placeholder,
          width / 2,
          height / 2,
          width * 0.86,
        );
        c.font = "21px OpenMono, monospace";
        c.fillText(
          dates.format(frames[ending ? frames.length - 1 : 0][0] * 1000),
          width / 2,
          height / 2 + 52,
        );
        c.restore();
      }
      if (!showLabels || opacity === 1) return;
      c.save();
      c.globalAlpha = 1 - opacity;
      const [stamp, n, items] = frames[min(i, frames.length - 1)];
      if (!transparent) {
        c.fillStyle = fade;
        c.fillRect(0, 0, width, height);
      }
      c.fillStyle = foreground;
      c.save();
      c.font = "600 " + (height < 900 ? 19 : 25) + "px Inter, sans-serif";
      c.fillText($("h1").textContent, 38, height * 0.047, width - 76);
      c.restore();
      c.fillText(dates.format(stamp * 1000), 38, height - 82);
      const mark = currentMilestone(marks, i);
      if (mark) {
        c.save();
        c.textAlign = "right";
        c.fillText(mark, width - 38, height - 82, width * 0.55);
        c.restore();
      }
      c.fillText(commitLabel(n) + " commits", 38, height - 42);
      c.textAlign = "right";
      c.fillText(
        items.toLocaleString("en-US") + " " + $("#unit").textContent,
        width - 38,
        height - 42,
      );
      c.restore();
    }
    let movie;
    if (format === "png") {
      paint(frame);
      movie = await new Promise((resolve) =>
        output.toBlob(resolve, "image/png"),
      );
      if (!movie) throw Error("Could not encode the PNG.");
    } else if (format === "webp") {
      const { animatedWebP } = await import("./webp.js");
      movie = await animatedWebP(
        output,
        paint,
        (p) => (status.textContent = "Rendering WebP · " + p + "%"),
        controller.signal,
        Number(length),
      );
    } else {
      const { encode } = await import("./encode.js");
      movie = await encode(
        output,
        paint,
        (p) => (status.textContent = "Rendering video · " + p + "%"),
        controller.signal,
        track === "none" ? null : await soundtrack(Number(length), track),
        Number(length),
      );
    }
    controller.signal.throwIfAborted();
    status.textContent = "";
    downloadBlob(movie, "git-bloom-" + theme + "." + format);
  } catch (e) {
    if (!controller.signal.aborted) status.setAttribute("data-error", "");
    status.textContent = controller.signal.aborted ? "" : e.message;
  } finally {
    controller = null;
    save.removeAttribute("aria-busy");
    save.textContent = "Export";
    speed.disabled =
      milestone.disabled =
      style.disabled =
      picker.disabled =
      play.disabled =
      slider.disabled =
      sound.disabled =
        false;
    if (resume && !document.hidden) setPlaying(true);
  }
};
