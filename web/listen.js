import { score, styles } from "./score.js";
import { fromDates } from "./timeline.js";

const { frames, seed } = fromDates(
  Array.from(
    { length: 480 },
    (_, i) => 1704067200 + Math.floor(i / 20) * 86400 + i,
  ),
  "Sample",
);
const status = document.querySelector("#sound-status");
let context, active, voice, request;
let generation = 0;

function stop() {
  generation++;
  cancelAnimationFrame(request);
  if (voice) {
    voice.onended = null;
    voice.stop();
    voice = null;
  }
  if (active) {
    active.textContent = "Play " + styles[active.dataset.sound];
    active.parentElement.querySelector("progress").value = 0;
  }
  active = null;
}
for (const button of document.querySelectorAll("[data-sound]")) {
  const style = button.dataset.sound;
  const progress = button.parentElement.querySelector("progress");
  button.onclick = async () => {
    const same = button === active;
    stop();
    if (same) return;
    const id = generation;
    active = button;
    button.textContent = "Preparing…";
    status.textContent = "";
    try {
      context ??= new AudioContext();
      await context.resume();
      const buffer = await score(frames, seed, progress.max, style);
      if (generation !== id) return;
      voice = context.createBufferSource();
      voice.buffer = buffer;
      voice.connect(context.destination);
      voice.onended = stop;
      const start = context.currentTime;
      voice.start(start);
      button.textContent = "Stop " + styles[style];
      function update() {
        progress.value = context.currentTime - start;
        request = requestAnimationFrame(update);
      }
      update();
    } catch {
      if (generation !== id) return;
      stop();
      status.textContent =
        "Could not start audio. Check your browser’s playback permissions.";
    }
  };
}
window.addEventListener("pagehide", stop);
