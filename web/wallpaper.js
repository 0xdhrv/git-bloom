// Shared limits keep two full-resolution canvases within 128 MiB of pixel data.
export function dimensions(value) {
  const match = /^(\d{3,4})x(\d{3,4})$/.exec(value);
  if (!match) return null;
  const [w, h] = match.slice(1).map(Number);
  return Math.min(w, h) >= 320 && Math.max(w, h) <= 7680 && w * h <= 16777216
    ? [w, h]
    : null;
}

export const ranges = {
  zoom: ["Scale", 40, 240, 110],
  horizontal: ["Horizontal", -50, 50, 0],
  vertical: ["Vertical", -50, 50, 0],
  rotate: ["Rotation", -180, 180, 0],
  hue: ["Hue", -180, 180, 0],
  glow: ["Glow", 0, 100, 25],
  moment: ["History", 1, 100, 100],
};

// Only periodic motion advances. The selected history frame and its
// active files stay fixed, including when the loop crosses the seam.
export function loopPose(progress, motion) {
  const cycle = (progress % 1) * Math.PI * 2;
  return {
    cycle,
    turn: motion === "orbit" ? cycle : 0.18 * Math.sin(cycle),
    scale: 1 + 0.029 * Math.sin(2 * cycle),
  };
}

export function wallpaperEditor(panel, download, draw) {
  const find = (id) => panel.querySelector("#" + id);
  const size = find("screen-size"),
    preview = find("wall-preview");
  const custom = find("custom-size"),
    color = find("wall-color");
  const background = find("wall-background");
  const sliders = {};
  for (const [key, [label, min, max, value]] of Object.entries(ranges)) {
    const row = document.createElement("label");
    row.append(label);
    const input = document.createElement("input");
    Object.assign(input, {
      type: "range",
      id: key,
      min,
      max,
      defaultValue: value,
      value,
    });
    sliders[key] = input;
    row.append(input, document.createElement("small"));
    const group =
      key === "moment"
        ? "screen"
        : ["hue", "glow"].includes(key)
          ? "color"
          : "framing";
    row.className = "wall-slider";
    find(group).append(row);
  }
  panel
    .querySelector("ui-segmented-control")
    .addEventListener("valuechange", (event) => {
      for (const group of ["screen", "framing", "color"])
        find(group).hidden = event.detail.value !== group;
    });
  const readSize = () =>
    dimensions(
      size.value === "custom"
        ? find("wall-width").value + "x" + find("wall-height").value
        : size.value,
    );
  const type = find("wall-type"),
    motion = find("wall-motion"),
    duration = find("wall-duration"),
    play = find("wall-play");
  let snapshot,
    request,
    progress = 0,
    paused = matchMedia("(prefers-reduced-motion: reduce)").matches;
  function stop() {
    cancelAnimationFrame(request);
  }
  function renderer(canvas, full) {
    const [width, height] = readSize();
    const ratio = full ? 1 : Math.min(1, 960 / Math.max(width, height));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    const w = canvas.width,
      h = canvas.height;
    const c = canvas.getContext("2d", { alpha: false });
    const values = Object.fromEntries(
      Object.entries(sliders).map(([k, input]) => [k, +input.value]),
    );
    const x = w * (0.5 + values.horizontal / 100),
      y = h * (0.5 + values.vertical / 100);
    const layer = document.createElement("canvas");
    const pixel = snapshot.theme === "pixelated" ? 0.25 : 1;
    layer.width = Math.round(w * pixel);
    layer.height = Math.round(h * pixel);
    const graph = layer.getContext("2d");
    // Use the same logical viewport at every resolution, including the preview.
    const scale = Math.min(width, height) / 1080;
    const zoom = values.zoom / 100;
    const frame =
      sliders.moment.value === sliders.moment.defaultValue
        ? snapshot.frame
        : Math.round(values.moment * 13.2);
    c.fillStyle = background.value === "theme" ? snapshot.bg : color.value;
    if (background.value === "gradient") {
      const gradient = c.createRadialGradient(
        x,
        y,
        0,
        x,
        y,
        Math.max(w, h) * 0.78,
      );
      gradient.addColorStop(0, color.value);
      gradient.addColorStop(1, snapshot.bg);
      c.fillStyle = gradient;
    }
    const movement = motion.value;
    return (position) => {
      const { cycle, turn, scale: breath } = loopPose(position, movement);
      graph.clearRect(0, 0, layer.width, layer.height);
      graph.save();
      const factor = scale * ratio * zoom * pixel * breath;
      graph.translate(x * pixel, y * pixel);
      graph.scale(factor, factor);
      graph.translate((-width / scale) * 0.5, (-height / scale) * 0.445);
      draw(
        graph,
        width / scale,
        height / scale,
        frame,
        snapshot.theme,
        snapshot.rotation + (values.rotate * Math.PI) / 180 + turn,
        cycle,
      );
      graph.restore();
      c.save();
      c.fillRect(0, 0, w, h);
      c.imageSmoothingEnabled = pixel === 1;
      if (values.hue) c.filter = "hue-rotate(" + values.hue + "deg)";
      c.drawImage(layer, 0, 0, w, h);
      if (values.glow) {
        c.globalCompositeOperation = "screen";
        c.globalAlpha = values.glow / 100;
        c.filter =
          "hue-rotate(" +
          values.hue +
          "deg) blur(" +
          Math.min(w, h) * 0.009 +
          "px)";
        c.drawImage(layer, 0, 0, w, h);
      }
      c.restore();
    };
  }
  function refresh() {
    stop();
    if (panel.hidden) return;
    custom.hidden = size.value !== "custom";
    color.hidden = background.value === "theme";
    const dims = readSize();
    const live = type.value === "mp4";
    play.hidden = find("wall-loop").hidden = !live;
    play.textContent = paused ? "Play" : "Pause";
    play.setAttribute("aria-label", play.textContent + " wallpaper preview");
    const odd = live && dims?.some((n) => n % 2);
    find("wall-info").textContent = !dims
      ? "Use 320–7680 px per side, up to 16 MP."
      : odd
        ? "MP4 needs even dimensions."
        : dims.join(" × ") + (live ? " · Silent MP4" : " · PNG");
    download.disabled = !dims || odd;
    download.textContent = live ? "Save live wallpaper" : "Save wallpaper";
    for (const [key, input] of Object.entries(sliders))
      input.nextElementSibling.textContent =
        input.value + (["rotate", "hue"].includes(key) ? "°" : "%");
    if (!dims) return;
    let last = performance.now();
    let painted = false;
    const paint = renderer(preview, false);
    function tick(now) {
      if (live && !paused) {
        request = requestAnimationFrame(tick);
        if (painted && now - last < 1000 / 30 - 1) return;
        painted = true;
        progress =
          (progress +
            Math.max(0, now - last) / (1000 * Number(duration.value))) %
          1;
        last = now;
      }
      paint(live ? progress : 0);
    }
    request = requestAnimationFrame(tick);
  }
  play.onclick = () => {
    paused = !paused;
    refresh();
  };
  panel.oninput = refresh;
  const initialColor = color.value;
  find("wall-reset").onclick = () => {
    for (const input of Object.values(sliders))
      input.value = input.defaultValue;
    background.value = "theme";
    color.value = initialColor;
    refresh();
  };
  return {
    stop,
    open(state) {
      progress = 0;
      snapshot = state;
      sliders.moment.value = sliders.moment.defaultValue = Math.max(
        1,
        Math.round(state.frame / 13.2),
      );
      refresh();
    },
    async export(signal, onProgress) {
      const canvas = document.createElement("canvas");
      const paint = renderer(canvas, true);
      try {
        if (type.value === "mp4") {
          const { encode } = await import("./encode.js");
          return await encode(
            canvas,
            paint,
            onProgress,
            signal,
            null,
            Number(duration.value),
            true,
          );
        }
        paint(0);
        return await new Promise((resolve, reject) =>
          canvas.toBlob((blob) => {
            if (blob) resolve(blob);
            else reject(Error("Try a smaller wallpaper size."));
          }, "image/png"),
        );
      } finally {
        canvas.width = 0;
      }
    },
  };
}
