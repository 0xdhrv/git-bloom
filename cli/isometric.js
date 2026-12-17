// All three views share the same plots, so changing the camera or theme
// preserves the location of each file. Rows are painted back to front.
export const isometric = ["city", "terraces", "grove"];

const skyline = [
  [0x5beaff, 0x295c9c, 0x122044],
  [0xe887ff, 0x7142a1, 0x301752],
  [0xff8279, 0x9e365e, 0x3c1b49],
];
const terraces = [
  [0x38ced0, 0x1789a2, 0x144764],
  [0x26dda7, 0x138e77, 0x0a5261],
  [0xa7eb69, 0x35a354, 0x12634b],
  [0xffeb97, 0xb88a47, 0x794e49],
];
const skies = {
  city: [0x100f29, 0x311557, 0x782463, 0xff4b86, 0xffbd83, 0x17102f, 0x46194c],
  terraces: [
    0x061835, 0x124067, 0x237e93, 0x75eddf, 0xfff9ce, 0x07335a, 0x11668a,
  ],
  grove: [0x211731, 0x803757, 0xf07958, 0xffaf57, 0xfff1b0, 0x261a37, 0x694054],
};

function landscape(canvas, theme, time) {
  const { width: w, height: h } = canvas;
  const [night, sky, mist, flare, sun, water, ripple] = skies[theme];
  const horizon = Math.floor(h * 0.56);
  const cx = Math.round(w * (theme === "city" ? 0.79 : 0.21));
  const cy = Math.round(h * (0.29 + 0.04 * Math.cos(time)));
  const radius = Math.min(w * 0.126, h * 0.202);
  canvas.clear(night);
  canvas.rect(0, horizon, w, h, water);
  for (let y = 0; y < horizon; y++) {
    const band = y / h;
    if (band > 0.15) canvas.rect(0, y, w, 1, band < 0.34 ? sky : mist);
    const dy = (y - cy) / radius;
    if (Math.abs(dy) > 1 || (theme === "city" && dy > 0 && (y - cy) % 3 === 1))
      continue;
    const dx = Math.round(radius * Math.sqrt(1 - dy * dy));
    canvas.line(cx - dx, y, cx + dx, y, dy < 0 ? sun : flare);
  }
  for (let i = 0; i < w * 0.32; i++) {
    const x = (i * 47.39) % w;
    const y = (i * i * 7.14) % (h * 0.25);
    canvas.set(x, y, Math.sin(time * 3 + i * 51) > 0.75 ? sun : mist);
  }
  for (let x = 0; x < w; x++) {
    const ridge =
      theme === "city"
        ? 0.03 * ((Math.floor(x / 3) * 31) % 6)
        : 0.11 + 0.08 * Math.sin(x * 0.16) + 0.05 * Math.sin(x * 0.42);
    canvas.line(x, horizon - h * ridge, x, horizon, sky);
  }
  for (let i = 0; i < w; i++) {
    const y = horizon + 1 + ((i * 13.31) % (h - horizon));
    const x = (i * 29.16 + 2 * Math.sin(time * 4 + i)) % w;
    canvas.line(
      x,
      y,
      x + (i % 4),
      y,
      Math.abs(x - cx) < radius * 0.72 ? (i % 4 ? mist : flare) : ripple,
    );
  }
}

function tower(canvas, x, y, size, height, palette, windows, tick) {
  const [roof, left, right] = palette;
  // Rasterize the visible faces one column at a time. Blank pixels hide
  // buildings behind this one and leave the shading legible without color.
  for (let dx = -size; dx <= size; dx++) {
    const dy = Math.round((size - Math.abs(dx)) / 2);
    const top = y - height;
    const edge = Math.abs(dx) === size || dx === 0;
    for (let z = 0; z < height; z++) {
      const lit =
        windows &&
        z % 2 === 1 &&
        Math.abs(dx) % 2 === 1 &&
        (z * 3 + dx + tick) % 5 < 2;
      const shade = dx < 0 ? left : right;
      const filled =
        canvas.mode === "blocks" ||
        edge ||
        z === 0 ||
        (dx < 0 ? (z + dx) % 2 === 0 : dx % 3 === 0);
      canvas.set(
        x + dx,
        y + dy - z,
        lit ? (dx < 0 ? 0xffdc99 : roof) : filled ? shade : -1,
      );
    }
    canvas.line(x + dx, top - dy, x + dx, top + dy, roof);
  }
}

const foliage = [
  [0x358880, 0x142f43, 0x77ba96],
  [0x15504e, 0x142138, 0x8ea765],
  [0x35446a, 0x19182f, 0x936487],
  [0xb64d42, 0x541f3c, 0xffab53],
];

function pine(canvas, x, y, size, height, tick, palette) {
  canvas.line(x, y, x, y - height, 0xf5b476);
  const sway = Math.sin(tick) * size * 0.14;
  for (let layer = 0; layer < 3; layer++) {
    const tip = y - height * (0.52 + layer * 0.24);
    const reach = size * (1.18 - layer * 0.21);
    const depth = Math.max(2, Math.round(height * 0.41));
    for (let dy = 0; dy <= depth; dy++) {
      const center = x + (sway * (y - tip - dy)) / height;
      const span = (reach * dy) / depth;
      canvas.line(center - span, tip + dy, center, tip + dy, palette[0]);
      canvas.line(center, tip + dy, center + span, tip + dy, palette[1]);
    }
    canvas.set(x + sway, tip, palette[2]);
  }
}

export function drawIsometric(
  canvas,
  theme,
  plots,
  side,
  maxLoad,
  angle,
  progress,
  pulse,
) {
  const time = progress * Math.PI * 2;
  const shaded = canvas.mode === "blocks";
  if (shaded) landscape(canvas, theme, time);
  const unit = Math.min(
    (canvas.width - 2) / (side * 2),
    (canvas.height * 0.78) / side,
  );
  const base = canvas.height * 0.7;
  const rise = canvas.height * 0.401;
  const size = Math.max(
    1,
    Math.round(unit * (theme === "terraces" ? 1 : 0.77)),
  );
  // Lay down the ground plane first so neighbouring tiles cannot
  // obscure the trunks and lower windows of the preceding row.
  if (shaded) {
    const soil =
      theme === "city"
        ? [0x35185c, 0xbc377c, 0x47236c]
        : theme === "grove"
          ? [0x21203f, 0x4a2646, 0x20152d]
          : terraces[0];
    for (let i = 0; i < side; i++)
      for (let j = 0; j < side; j++) {
        tower(
          canvas,
          Math.round(canvas.width / 2 + (i - j) * unit),
          Math.round(base + (i + j - side + 1) * unit * 0.32),
          Math.ceil(unit),
          1,
          soil,
          false,
          0,
        );
      }
  }
  for (let row = 0; row < 2 * side - 1; row++) {
    for (
      let col = Math.max(0, row - side + 1);
      col <= Math.min(row, side - 1);
      col++
    ) {
      let i = col,
        j = row - col;
      for (let turn = 0; turn < angle; turn += 90) [i, j] = [j, side - 1 - i];
      const id = i * side + j;
      const load = plots[id];

      const x = Math.round(canvas.width / 2 + (2 * col - row) * unit);
      const y = Math.round(base + (row - side + 1) * unit * 0.32);
      if (!load) continue;
      const level = Math.sqrt(load / maxLoad);
      const h = Math.max(
        1,
        Math.round(
          rise * level * (1 + 0.065 * Math.sin(time * 3 + id) + 0.09 * pulse),
        ),
      );
      const tick = id * 17 + progress * Math.PI * 4;
      if (theme === "grove") {
        pine(
          canvas,
          x,
          y,
          Math.min(unit, h * 0.43),
          h,
          tick,
          foliage[id % foliage.length],
        );
      } else if (theme === "city") {
        const palette = skyline[id % 3];
        tower(canvas, x, y, size, h, palette, true, Math.floor(tick));
        if (h > rise * 0.65) {
          canvas.line(x, y - h, x, y - h - 3, palette[0]);
          canvas.set(
            x,
            y - h - 3,
            Math.cos(tick * 3) > 0.4 ? 0xfff8c9 : 0xff3c70,
          );
        }
      } else {
        const step = Math.min(3, Math.floor(level * 3.5));
        const wave = Math.sin(progress * Math.PI * 6 + (i + j) * 0.86);
        const elevation = Math.max(1, Math.round(h * 0.72 + wave));
        tower(canvas, x, y, size, elevation, terraces[step], false, 0);
        if (id % 4 === 1 && elevation > 3) {
          for (let z = 0; z <= elevation; z++) {
            canvas.set(
              x - 1,
              y + Math.floor(size / 2) - z,
              (z + Math.floor(time * 7)) % 4 ? 0x63dfee : 0xd2ffff,
            );
          }
        }
      }
    }
  }
  if (theme === "grove" && shaded) {
    for (let i = 0; i < canvas.width / 4; i++) {
      const x =
        canvas.width * (0.16 + 0.68 * ((i * 0.618) % 1)) +
        2 * Math.cos(i + time * 2);
      const y =
        canvas.height * (0.45 + 0.38 * ((i * 0.37) % 1)) +
        2 * Math.sin(time * 3 + i);
      if (Math.sin(time * 4 + i * 7) > 0.23) canvas.set(x, y, 0xffda74);
    }
  }
}
