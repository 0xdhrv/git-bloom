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
  let snapshot, request;
  function paint(canvas, full) {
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
    graph.translate(x * pixel, y * pixel);
    graph.scale(scale * ratio * zoom * pixel, scale * ratio * zoom * pixel);
    graph.translate((-width / scale) * 0.5, (-height / scale) * 0.445);
    const frame =
      sliders.moment.value === sliders.moment.defaultValue
        ? snapshot.frame
        : Math.round(values.moment * 13.2);
    draw(
      graph,
      width / scale,
      height / scale,
      frame,
      snapshot.theme,
      snapshot.rotation + (values.rotate * Math.PI) / 180,
    );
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
    layer.width = 0;
  }
  function refresh() {
    cancelAnimationFrame(request);
    if (panel.hidden) return;
    custom.hidden = size.value !== "custom";
    color.hidden = background.value === "theme";
    const dims = readSize();
    find("wall-info").textContent = dims
      ? dims.join(" × ") + " · PNG"
      : "Use 320–7680 px per side, up to 16 MP.";
    download.disabled = !dims;
    for (const [key, input] of Object.entries(sliders))
      input.nextElementSibling.textContent =
        input.value + (["rotate", "hue"].includes(key) ? "°" : "%");
    if (dims) request = requestAnimationFrame(() => paint(preview, false));
  }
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
    open(state) {
      snapshot = state;
      sliders.moment.value = sliders.moment.defaultValue = Math.max(
        1,
        Math.round(state.frame / 13.2),
      );
      refresh();
    },
    export() {
      const canvas = document.createElement("canvas");
      paint(canvas, true);
      return new Promise((resolve, reject) =>
        canvas.toBlob((blob) => {
          canvas.width = 0;
          if (blob) resolve(blob);
          else reject(Error("Try a smaller wallpaper size."));
        }, "image/png"),
      );
    },
  };
}
