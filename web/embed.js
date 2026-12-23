import { publicTimeline, sharedRequest } from "./share.js";

const player = document.querySelector("iframe");
const message = document.querySelector("#message");
const params = new URLSearchParams(location.search);
try {
  const { input, filters, speed } = sharedRequest(params);
  const controller = new AbortController();
  window.addEventListener("pagehide", () => controller.abort(), { once: true });
  const data = await publicTimeline(
    input,
    controller.signal,
    (i, n) => {
      message.textContent = "Reading page " + i + " of " + n + "…";
    },
    filters,
  );
  document.title = player.title = data.repo + " — Git Bloom";
  const timeout = setTimeout(() => {
    message.textContent = "The player didn’t load. Reload to try again.";
  }, 20000);
  window.addEventListener("message", (event) => {
    if (
      event.origin !== location.origin ||
      event.source !== player.contentWindow
    )
      return;
    if (event.data === "ready")
      player.contentWindow.postMessage(
        { bloom: { ...data, speed } },
        location.origin,
      );
    if (event.data === "painted") {
      clearTimeout(timeout);
      message.textContent = "";
      player.inert = false;
    }
  });
  player.src =
    "./player.html?" +
    new URLSearchParams({
      theme: params.get("theme") || "classic",
      sound: params.get("sound") || "none",
    });
} catch (error) {
  message.textContent =
    error instanceof TypeError
      ? "Could not reach GitHub. Reload to try again."
      : error.message;
}
