import { styles } from "./score.js";
import { themes } from "./themes.js";
import "./ui.js";
import { publicTimeline, sharedRequest, shareLinks } from "./share.js";
import { fromDates } from "./timeline.js";
const $ = (s) => document.querySelector(s);
const player = $("#preview"),
  file = $("#file"),
  localTitle = $("#local-title"),
  notice = $("#notice");
const params = new URLSearchParams(location.search);
let sound = params.get("sound");
if (!sound) {
  try {
    sound = localStorage.getItem("bloom-sound");
  } catch {}
}
if (sound !== "none" && !Object.hasOwn(styles, sound)) sound = null;
let theme = params.get("theme") || "classic";
if (!Object.hasOwn(themes, theme)) theme = "classic";
const sampleDates = Array.from(
  { length: 2400 },
  (_, i) =>
    1704067200 +
    Math.floor((Math.floor(i / 160) * 22 + (i % 160) ** 1.9 / 1060) * 86400),
);
const sample = fromDates(sampleDates, "Sample");
let localFile,
  speed = 1;
const since = $("#since"),
  until = $("#until"),
  path = $("#path");
const left = $("#start-day"),
  right = $("#end-day");
const filters = () => ({
  since: since.value || undefined,
  until: until.value || undefined,
  path: path.value.trim(),
});
function syncHandles() {
  left.value = since.value ? since.valueAsNumber / 86400000 : left.min;
  right.value = until.value ? until.valueAsNumber / 86400000 : right.max;
  for (const handle of [left, right])
    handle.setAttribute(
      "aria-valuetext",
      new Date(+handle.value * 86400000).toISOString().slice(0, 10),
    );
  const span = +right.max - +left.min || 1;
  const start = (100 * (+left.value - +left.min)) / span;
  const end = (100 * (+right.max - +right.value)) / span;
  $("#bounds span").style.clipPath = "inset(0 " + end + "% 0 " + start + "%)";
  left.style.zIndex = +right.value === +right.max ? "1" : "0";
}
function setBounds(data) {
  for (const handle of [left, right]) {
    handle.min = Math.floor(data.frames[0][0] / 86400);
    handle.max = Math.floor(data.frames.at(-1)[0] / 86400);
  }
  $("#bounds").hidden = left.min === left.max;
  syncHandles();
}
since.oninput = until.oninput = syncHandles;
left.oninput = () => {
  since.valueAsNumber = Math.min(+left.value, +right.value) * 86400000;
  syncHandles();
};
right.oninput = () => {
  until.valueAsNumber = Math.max(+left.value, +right.value) * 86400000;
  syncHandles();
};
$("#filter-toggle").onclick = () => {
  $("#filters").hidden = !$("#filters").hidden;
  $("#filter-toggle").setAttribute(
    "aria-expanded",
    String(!$("#filters").hidden),
  );
};
function clearFilters() {
  since.value = until.value = path.value = "";
  syncHandles();
}
$("#clear-filters").onclick = () => {
  clearFilters();
  $("#apply-filters").click();
};
$("#apply-filters").onclick = () => {
  if (pending) return;
  if ($("#url").value.trim()) return $("#repo").requestSubmit();
  if (path.value.trim()) {
    notice.textContent = "Enter a GitHub repository to filter by path.";
    return;
  }
  if (localFile) return openLog(localFile);
  try {
    const data = fromDates(sampleDates, "Sample", undefined, filters());
    notice.textContent = "";
    show(data, true);
  } catch (err) {
    notice.textContent = err.message;
  }
};
let current = sample,
  pending,
  drawTimer;
const stage = $("#stage"),
  progress = $("#loading progress");
function loading(label, percent) {
  clearTimeout(drawTimer);
  stage.setAttribute("aria-busy", String(Boolean(label)));
  player.inert = Boolean(label);
  $("#loading span").textContent = label;
  if (percent === undefined) progress.removeAttribute("value");
  else progress.value = percent;
}
const share = $("#share"),
  fallback = $("#share textarea"),
  feedback = $("#share span");
function publicLinks() {
  const origin = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
    ? "https://git-bloom.dhrv.pw"
    : location.origin;
  return shareLinks(origin, current, { theme, sound, speed });
}
function syncShare() {
  share.hidden = !current.repo;
  fallback.hidden = true;
  fallback.value = feedback.textContent = "";
  if (current.repo) {
    const { link } = shareLinks(location.origin, current, {
      theme,
      sound,
      speed,
    });
    history.replaceState(null, "", link);
  } else {
    const url = new URL(location.href);
    for (const key of ["repo", "ref", "since", "until", "path", "speed"])
      url.searchParams.delete(key);
    if (theme !== "classic" || url.searchParams.has("theme"))
      url.searchParams.set("theme", theme);
    if (sound) url.searchParams.set("sound", sound);
    history.replaceState(null, "", url);
  }
}
for (const kind of ["link", "embed"]) {
  $("#copy-" + kind).onclick = async () => {
    if (!current.repo) return;
    const source = current;
    const text = publicLinks()[kind];
    fallback.hidden = true;
    try {
      await navigator.clipboard.writeText(text);
      if (source === current)
        feedback.textContent = kind === "link" ? "Link copied" : "Embed copied";
    } catch {
      if (source !== current) return;
      fallback.value = text;
      fallback.hidden = false;
      fallback.select();
      feedback.textContent = "Selected for copying";
    }
  };
}
function show(data, keepBounds = false) {
  loading("Drawing the first frame…");
  drawTimer = setTimeout(() => {
    loading("");
    notice.textContent =
      "The preview didn’t load. Refresh the page to try again.";
  }, 20000);
  current = data;
  syncShare();
  if (!keepBounds) setBounds(data);
  const local = Boolean(localFile);
  $("#filter-toggle").textContent =
    since.value || until.value || path.value.trim() ? "Filters •" : "Filters";
  $("#local-name").hidden = !local;
  localTitle.value = local ? data.title : "";
  example();
  $("#reset").hidden = data === sample;
  player.src =
    "player.html?theme=" +
    theme +
    (sound ? "&sound=" + encodeURIComponent(sound) : "");
}
window.addEventListener("message", (e) => {
  if (e.origin !== location.origin || e.source !== player.contentWindow) return;
  if (e.data === "ready")
    player.contentWindow.postMessage(
      { bloom: { ...current, speed } },
      location.origin,
    );
  else if (e.data === "painted" && !pending) loading("");
  else if (e.data === "export-open")
    player.scrollIntoView({ block: "nearest" });
  else if (e.data?.speed) {
    speed = e.data.speed;
    syncShare();
    example();
  } else if (e.data?.theme || e.data?.sound) {
    if (e.data.theme) theme = e.data.theme;
    if (e.data.sound === "none" || Object.hasOwn(styles, e.data.sound))
      sound = e.data.sound;
    syncShare();
    example();
  }
});
let command = "preview";
if (!params.has("repo")) show(sample);
localTitle.oninput = () => {
  current.title = localTitle.value.trim() || localTitle.placeholder;
  player.contentWindow.postMessage({ title: current.title }, location.origin);
};
$("#open").onclick = () => file.click();
$("#reset").onclick = () => {
  $("#url").value = "";
  clearFilters();
  localFile = undefined;
  show(sample);
  notice.textContent = "";
  player.scrollIntoView({ block: "nearest" });
};
function busy(active) {
  $("#generate").textContent = active ? "Cancel" : "Generate";
  $("#url").readOnly = $("#open").disabled = $("#reset").disabled = active;
  share.inert = localTitle.disabled = $("#filters").disabled = active;
  $("#url").required = !active;
}
file.onchange = () => {
  const input = file.files[0];
  if (!input || pending) return;
  file.value = "";
  openLog(input);
};
function openLog(input) {
  const worker = new Worker("./log-worker.js", { type: "module" });
  function finish(message) {
    loading("");
    worker.terminate();
    pending = null;
    busy(false);
    notice.textContent = message;
  }
  pending = { abort: () => finish("Canceled.") };
  busy(true);
  notice.textContent = "";
  loading("Reading local history…");
  worker.onerror = () =>
    finish("Could not process this file. Try a smaller log.");
  worker.onmessage = ({ data }) => {
    if (data.error) return finish(data.error);
    if (data.progress !== undefined) {
      loading(
        data.progress === 100
          ? "Building timeline…"
          : `Reading history · ${data.progress}%`,
        data.progress,
      );
      return;
    }
    $("#url").value = "";
    finish(input.name);
    const same = localFile === input;
    if (same) data.timeline.title = current.title;
    localFile = input;
    path.value = "";
    show(data.timeline, same && Boolean(since.value || until.value));
    player.scrollIntoView({ block: "nearest" });
  };
  worker.postMessage({ file: input, filters: filters() });
}
function example() {
  const flags = {
    preview: "--serve",
    mp4: "--mp4 bloom.mp4",
    webp: "--webp bloom.webp --duration 11",
    png: "--png bloom.png --transparent",
    site: "--out bloom",
  };
  const cli = "npx git-bloom";
  const audio = Object.hasOwn(styles, sound) ? " --sound " + sound : "";
  $("#command").textContent =
    `${cli} . --theme ${theme}${["png", "webp"].includes(command) ? "" : audio} ${flags[command]}`;
  $("#prompt").textContent = current.repo
    ? `Open ${publicLinks().link} and export this Git Bloom history as a portrait MP4 with music. Verify that it plays.`
    : `Animate this repository locally with Git Bloom. Run ${cli} . --theme ${theme}${audio} --mp4 bloom.mp4 from the checkout. Verify that the portrait video plays with music.`;
}
$("ui-segmented-control").addEventListener("valuechange", (e) => {
  command = e.detail.value;
  example();
});
$("#repo").onsubmit = async (e) => {
  e.preventDefault();
  if (pending) {
    pending.abort();
    return;
  }
  await generate();
};
async function generate(ref) {
  const controller = new AbortController();
  try {
    pending = controller;
    busy(true);
    notice.textContent = "";
    loading("Reading GitHub history…");
    const data = await publicTimeline(
      $("#url").value,
      controller.signal,
      (i, n) => loading("Reading page " + i + " of " + n, (100 * (i - 1)) / n),
      { ...filters(), ref },
    );
    controller.signal.throwIfAborted();
    const { repo, total } = data;
    if (total) {
      notice.textContent =
        "Sampled " +
        data.frames.at(-1)[1].toLocaleString() +
        " of " +
        total.toLocaleString() +
        " commits across the timeline. Interim counts are estimates. Open a local file for every commit.";
    } else notice.textContent = "";
    localFile = undefined;
    show(data, current.repo === repo && Boolean(since.value || until.value));
  } catch (err) {
    if (!player.hasAttribute("src")) show(sample);
    else loading("");
    notice.textContent = controller.signal.aborted
      ? "Canceled."
      : err instanceof TypeError
        ? "Could not reach GitHub. Check your connection or try a local file."
        : err.message;
  } finally {
    pending = null;
    busy(false);
  }
}

if (params.has("repo")) {
  try {
    const request = sharedRequest(params);
    $("#url").value = request.input;
    since.value = request.filters.since ?? "";
    until.value = request.filters.until ?? "";
    path.value = request.filters.path ?? "";
    speed = request.speed;
    await generate(request.filters.ref);
  } catch (error) {
    show(sample);
    notice.textContent = error.message;
  }
}
