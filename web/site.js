const $ = (selector) => document.querySelector(selector);
const system = matchMedia("(prefers-color-scheme: dark)");
function setMode(mode) {
  document.documentElement.dataset.mode = mode;
  $("#mode").setAttribute("aria-pressed", String(mode === "dark"));
}
let preference;
try {
  preference = localStorage.getItem("bloom-mode");
} catch {}
const follow = () => setMode(preference || (system.matches ? "dark" : "light"));
follow();
system.addEventListener("change", follow);
$("#mode").onclick = () => {
  preference =
    document.documentElement.dataset.mode === "dark" ? "light" : "dark";
  try {
    localStorage.setItem("bloom-mode", preference);
  } catch {}
  follow();
};

for (const btn of document.querySelectorAll(".copy"))
  btn.onclick = async () => {
    const source =
      btn.id === "agent" ? $("#prompt") : btn.previousElementSibling;
    const text = source.textContent;
    const original = btn.id === "agent" ? "Copy prompt" : "Copy";
    try {
      await navigator.clipboard.writeText(text);
      if (source.textContent !== text) return;
      btn.textContent = "Copied";
    } catch {
      window.getSelection().selectAllChildren(source);
      btn.textContent = "Selected";
    }
    clearTimeout(btn.timer);
    btn.timer = setTimeout(() => (btn.textContent = original), 1500);
  };

if ($("#repo")) await import("./home.js");
if ($("#listen")) await import("./listen.js");

if ($("#views")) {
  const descriptions = {
    classic: "glowing strands spreading into a fan",
    sunflower: "golden petals curling around spiral seeds",
    rings: "five crossing orbits of light",
    galaxy: "stars in three purple spiral arms",
    helix: "two twisting rails joined by file rungs",
    city: "neon towers beside a striped sunset",
    terraces: "stepped green islands and waterfalls",
    grove: "pines and fireflies at sunset",
  };
  function showView() {
    const view = $("#views input:checked").value;
    const frame = $("#terminal-frame");
    frame.src = "/media/terminal-" + view + ".webp";
    frame.alt =
      view[0].toUpperCase() +
      view.slice(1) +
      " terminal preview with " +
      descriptions[view];
    for (const button of document.querySelectorAll("article .copy")) {
      clearTimeout(button.timer);
      button.textContent = "Copy";
    }
    const flags = "--theme " + view;
    $("#play-command").textContent = "npx git-bloom . --tui " + flags;
    $("#cast-command").textContent =
      "npx git-bloom . --cast history.cast " + flags + " --duration 11";
  }
  $("#views").addEventListener("change", showView);
  showView();
}
