import { styles } from "./score.js";
import { themes } from "./themes.js";
import "./ui.js";
import { repository, loadHistory } from "./github.js";
import { fromDates } from "./timeline.js";
const $ = (s) => document.querySelector(s);
const player = $("#preview"),
  file = $("#file"),
  notice = $("#notice");
const params = new URLSearchParams(location.search);
let sound = params.get("sound");
if (!sound) {
  try {
    sound = localStorage.getItem("bloom-sound");
  } catch {}
}
if (!Object.hasOwn(styles, sound)) sound = null;
let theme = params.get("theme") || "classic";
if (!Object.hasOwn(themes, theme)) theme = "classic";
const sample = fromDates(
  Array.from(
    { length: 2400 },
    (_, i) =>
      1704067200 +
      Math.floor((Math.floor(i / 160) * 22 + (i % 160) ** 1.9 / 1060) * 86400),
  ),
  "Sample",
);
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
function show(data) {
  loading("Drawing the first frame…");
  drawTimer = setTimeout(() => {
    loading("");
    notice.textContent =
      "The preview didn’t load. Refresh the page to try again.";
  }, 20000);
  current = data;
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
    player.contentWindow.postMessage({ bloom: current }, location.origin);
  else if (e.data === "painted" && !pending) loading("");
  else if (e.data?.theme || e.data?.sound) {
    if (e.data.theme) theme = e.data.theme;
    if (Object.hasOwn(styles, e.data.sound)) sound = e.data.sound;
    const url = new URL(location.href);
    url.searchParams.set("theme", theme);
    if (sound) url.searchParams.set("sound", sound);
    history.replaceState(null, "", url);
    example();
  }
});
let command = "preview";
show(sample);
$("#open").onclick = () => file.click();
$("#reset").onclick = () => {
  $("#url").value = "";
  show(sample);
  notice.textContent = "";
  player.scrollIntoView({ block: "nearest" });
};
function busy(active) {
  $("#generate").textContent = active ? "Cancel" : "Generate";
  $("#url").readOnly = $("#open").disabled = $("#reset").disabled = active;
  $("#url").required = !active;
}
file.onchange = () => {
  const input = file.files[0];
  if (!input || pending) return;
  file.value = "";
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
    show(data.timeline);
    player.scrollIntoView({ block: "nearest" });
  };
  worker.postMessage(input);
};
function example() {
  const flags = {
    preview: "--serve",
    mp4: "--mp4 bloom.mp4",
    site: "--out bloom",
  };
  const cli = "npx git-bloom";
  const audio = Object.hasOwn(styles, sound) ? " --sound " + sound : "";
  $("#command").textContent =
    `${cli} . --theme ${theme}${audio} ${flags[command]}`;
  $("#prompt").textContent = current.repo
    ? `Open https://git-bloom.dhrv.pw/?theme=${theme}${sound ? "&sound=" + sound : ""} and generate an animation for https://github.com/${current.repo}. Export a portrait MP4 with music and verify that it plays.`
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
  const controller = new AbortController();
  try {
    const repo = repository($("#url").value);
    pending = controller;
    busy(true);
    notice.textContent = "";
    loading("Reading " + repo + "…");
    const { dates, total, seed } = await loadHistory(
      repo,
      controller.signal,
      (i, n) => loading(`Reading page ${i} of ${n}`, (100 * (i - 1)) / n),
    );
    controller.signal.throwIfAborted();
    const data = fromDates(dates, repo, seed);
    data.repo = repo;
    if (total > dates.length) {
      data.mode = "sampled days";
      data.total = total;
      notice.textContent =
        "Sampled " +
        dates.length.toLocaleString() +
        " of " +
        total.toLocaleString() +
        " commits across the timeline. Interim counts are estimates. Open a local file for every commit.";
    } else notice.textContent = "";
    show(data);
  } catch (err) {
    loading("");
    notice.textContent = controller.signal.aborted
      ? "Canceled."
      : err instanceof TypeError
        ? "Could not reach GitHub. Check your connection or try a local file."
        : err.message;
  } finally {
    pending = null;
    busy(false);
  }
};
for (const btn of document.querySelectorAll(".copy"))
  btn.onclick = async () => {
    const source =
      btn.id === "agent" ? $("#prompt") : btn.previousElementSibling;
    const original = btn.id === "agent" ? "Copy prompt" : "Copy";
    try {
      await navigator.clipboard.writeText(source.textContent);
      btn.textContent = "Copied";
    } catch {
      window.getSelection().selectAllChildren(source);
      btn.textContent = "Selected";
    }
    clearTimeout(btn.timer);
    btn.timer = setTimeout(() => (btn.textContent = original), 1500);
  };
