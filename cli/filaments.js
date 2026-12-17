const tau = Math.PI * 2;
const { sin, cos, sqrt } = Math;
const palettes = {
  classic: [0x7564ff, 0xc582ff, 0xff7899, 0xffb957, 0xffefba],
  sunflower: [0xe24868, 0xff7735, 0xffae33, 0xffdb63, 0xfff3bc],
  rings: [0x7157d7, 0x5993ff, 0x42deda, 0x94ffdf, 0xebfffa],
  galaxy: [0x6350be, 0x9980ff, 0xf888df, 0xffb69b, 0xfff6cc],
  helix: [0x4673ff, 0x55dfff, 0xd4fffb, 0xffb878, 0xff586e],
};

// Scatter light from occupied Braille cells into their immediate neighbours.
// Sample the original foreground before replacing styles with packed RGB.
export function illuminate(cells, styles, area) {
  const { columns: w, rows: h } = area;
  const stride = cells.columns;
  const offset = area.y * stride + area.x;
  const light = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = offset + y * stride + x;
      if (cells.chars[i] === 32) continue;
      const c = styles.foregrounds[cells.styles[i]];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) continue;
          const k = ((y + dy) * w + x + dx) * 3;
          const power = 0.066 / (1 + dx * dx + dy * dy * 3);
          light[k] += ((c >> 16) & 255) * power;
          light[k + 1] += ((c >> 8) & 255) * power;
          light[k + 2] += (c & 255) * power;
        }
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = offset + y * stride + x,
        k = (y * w + x) * 3;
      const bg =
        ((8 + light[k]) << 16) |
        ((8 + light[k + 1]) << 8) |
        (16 + light[k + 2]);
      cells.styles[i] = styles.rgb(styles.foregrounds[cells.styles[i]], bg);
    }
}

export function drawFilaments(canvas, theme, active, progress, seed, pulse) {
  const cx = canvas.width / 2,
    cy = canvas.height / 2;
  const size = Math.min(cx, cy) * 0.92;
  const time = progress * tau;
  const phase = time + seed;
  const palette = palettes[theme];
  const ink = (t) => palette[Math.min(4, Math.floor(t * 5))];
  // Bound the density by the available dots, retaining samples across the
  // whole birth order even for repositories with thousands of files.
  const n = Math.min(
    active.length,
    Math.ceil(cx * (theme === "classic" ? 0.55 : 1.5)),
  );
  const file = (i) => active[Math.floor((i * active.length) / n)];
  const open = active.reduce((peak, f) => Math.max(peak, f.growth), 0);
  const spark = (x, y, c, bright) => {
    canvas.set(x, y, c);
    if (bright) {
      canvas.line(x - 1, y, x + 1, y, c);
      canvas.line(x, y - 1, x, y + 1, c);
    }
  };
  if (theme === "classic") {
    // A fan of streamlines with a travelling wave and incandescent tips.
    for (let i = 0; i < n; i++) {
      const f = file(i),
        u = ((i + 0.5) / n) * 2 - 1;
      const reach = 0.63 + 0.33 * f.radius;
      const length = reach * f.growth;
      let x = cx,
        y = cy * 1.94;
      for (let j = 1; j <= 32; j++) {
        const t = j / 32,
          v = t * length;
        const a = phase * 1.8 + v * 7 + u * 2;
        const nx = cx + cx * v * (u + 0.18 * sin(a) + 0.07 * f.bend);
        const ny = cy * (1.94 - v * (1.95 - 0.69 * u * u + 0.15 * cos(a + u)));
        const flare = cos(10 * v - time * 4 + f.angle);
        canvas.line(
          x,
          y,
          nx,
          ny,
          ink(0.7 * t + 0.14 * (1 + flare) + pulse * 0.12),
        );
        x = nx;
        y = ny;
      }
      spark(x, y, 0xfff5cb, sin(f.angle * 13 + time * 4) > 0.75);
      for (let j = 1; j <= 3; j++) {
        const dust = (progress * 3 + f.radius * 17 + j * 0.31) % 1;
        canvas.set(
          x + dust * cx * 0.09 * sin(phase + j + i),
          y - dust * cy * 0.38,
          ink(1 - dust),
        );
      }
    }
  } else if (theme === "sunflower") {
    const petals = 8 + Math.min(13, Math.floor(sqrt(active.length)));
    for (let i = 0; i < petals; i++) {
      const f = file(i % n);
      const a = (i * tau) / petals + phase * 0.42;
      for (let j = 0; j < 100; j++) {
        const t = (tau * j) / 100;
        const r =
          size *
          open *
          (0.25 +
            (0.56 + 0.17 * f.radius + 0.04 * sin(time * 3 + a * 5)) *
              sin(t / 2));
        const b = a + 0.19 * sin(t) + 0.23 * cos(t) + 0.09 * sin(phase * 2 + a);
        canvas.set(
          cx + r * cos(b),
          cy + r * sin(b),
          ink(0.13 + 0.78 * sin(t / 2) + pulse * 0.1),
        );
      }
    }
    for (let i = 0; i < n; i++) {
      const a = phase + i * 2.39996323,
        r = size * 0.34 * sqrt((i + 0.5) / n) * file(i).growth;
      spark(
        cx + r * cos(a),
        cy + r * sin(a),
        ink(0.46 + 0.44 * cos(i + phase)),
        n < 12,
      );
    }
  } else if (theme === "rings") {
    for (let ring = 0; ring < 5; ring++) {
      const tilt = 0.47 * sin(phase + ring * 1.25);
      const radius = Math.min(cx * 0.9, cy * 1.65) * open * (1 - ring * 0.11);
      const steps = Math.ceil(radius * 5) + 1;
      for (let j = 0; j < steps; j++) {
        const a = (tau * j) / steps + time * (ring % 2 ? -0.6 : 0.6),
          dx = radius * cos(a),
          dy = radius * 0.32 * sin(a);
        const x = cx + dx * cos(tilt) - dy * sin(tilt),
          y = cy + dx * sin(tilt) + dy * cos(tilt);
        const trail =
          (j / steps + progress * (2 + ring * 0.27) + ring * 0.37) % 1;
        if (trail > 0.32 || j % 3 === 0) canvas.set(x, y, ink(trail ** 2));
        if (j % Math.max(1, Math.floor(steps / Math.ceil(n / 5))) === 0) {
          const f = file(
            (ring + 5 * Math.floor((j * Math.ceil(n / 5)) / steps)) % n,
          );
          canvas.circle(x, y, (1.1 + f.radius + pulse) * f.growth, f.color);
        }
        if (trail > 1 - 1 / steps) spark(x, y, 0xffffff, true);
      }
    }
  } else if (theme === "galaxy") {
    for (let i = 0; i < n; i++) {
      const f = file(i),
        r = sqrt((i + 0.5) / n) * f.growth;
      for (let j = 0; j < 13; j++) {
        const a =
          phase * 1.35 +
          6 * r +
          ((i % 3) * tau) / 3 +
          0.27 * f.bend -
          j * 0.046;
        const distance = r * (1 + 0.13 * sin(31 * i + j * 62.7 + f.angle));
        const x = distance * cos(a),
          y = distance * sin(a);
        spark(
          cx + Math.min(cx * 0.84, cy * 1.86) * x,
          cy + cy * (0.68 * y - 0.38 * x + 0.13 * f.slope),
          ink(Math.max(0, 1 - r * 0.64 - j * 0.028 + pulse * 0.16)),
          j === 0 && sin(i * 35 + time * 4) > 0.91,
        );
      }
    }
    canvas.circle(cx, cy, size * (0.075 + pulse * 0.055) * open, 0xfff7cd);
  } else {
    // Draw the ladder first, then weave two bright rails over it.
    const point = (u, sign) => {
      const a = phase * 2 + u * tau * 1.65;
      const amp = sign * open * (0.7 + 0.13 * sin(u * tau + time));
      return [
        cx * (0.11 + 1.78 * u + 0.09 * amp * cos(a)),
        cy * (1 + amp * sin(a)),
      ];
    };
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n,
        f = file(i);
      const [x, y] = point(u, f.growth),
        [a, b] = point(u, -f.growth);
      if (i % Math.ceil((n * 2.7) / cx) === 0) canvas.line(x, y, a, b, f.color);
    }
    for (const sign of [-1, 1]) {
      for (let i = 0; i <= canvas.width; i++) {
        const u = i / canvas.width;
        const beat = (cos(u * tau * 4 - time * 5) + 1) / 2;
        canvas.circle(
          ...point(u, sign),
          1 + beat ** 4 * 1.6 + pulse,
          ink(0.5 + sign * (0.48 - 0.4 * beat ** 3)),
        );
      }
    }
  }
}
