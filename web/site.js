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

if ($("#repo")) await import("./home.js");
if ($("#listen")) await import("./listen.js");
