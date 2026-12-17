import { randomSequence } from "./rhythm.js";

// Build parent-first. Every shoot starts at its parent's moving tip, so
// scrubbing and rendering a single export frame need no simulation history.
export function fractal(theme, seed, total) {
  const random = randomSequence(seed);
  const crystal = theme === "crystal";
  const fern = theme === "fern";
  const levels = Math.min(11, 5 + Math.floor(Math.log2(total + 1) * 0.65));
  const nodes = [];
  const spread = 0.4 + random() * 0.16;
  function grow(parent, angle, length, depth, limit, start, interval) {
    const x = (parent?.x ?? 0) + Math.cos(angle) * length;
    const y = (parent?.y ?? 0) + Math.sin(angle) * length;
    const node = {
      parent,
      x,
      y,
      angle,
      length,
      depth,
      start,
      interval,
      phase: random() * Math.PI * 2,
      tip: depth === limit,
    };
    nodes.push(node);
    if (node.tip) return;
    const next = start + interval;
    if (crystal) {
      for (const side of [-1, 0, 1])
        grow(
          node,
          angle + (side * Math.PI) / 3,
          length * (side ? spread * 0.84 : 0.74),
          depth + 1,
          limit,
          next,
          interval,
        );
    } else {
      for (const side of [-1, 1]) {
        const bend = side * spread * (0.59 + random() * 0.8);
        grow(
          node,
          angle + bend,
          length * (0.64 + random() * 0.2),
          depth + 1,
          limit,
          next,
          interval * (0.8 + 0.2 * random()),
        );
      }
    }
  }
  if (crystal) {
    const limit = Math.min(6, Math.floor(levels / 2) + 1);
    for (let i = 0; i < 6; i++)
      grow(null, (i * Math.PI) / 3, 1, 0, limit, 0, 1 / (limit + 1));
  } else if (fern) {
    let stem;
    for (let i = 0; i < 28; i++) {
      const angle = -1.95 + i * 0.037;
      stem = {
        parent: stem,
        x: (stem?.x ?? 0) + Math.cos(angle),
        y: (stem?.y ?? 0) + Math.sin(angle),
        angle,
        length: 1,
        depth: i / 7,
        start: i / 36,
        interval: 1 / 36,
        phase: 0,
      };
      nodes.push(stem);
      for (const side of [-1, 1])
        grow(
          stem,
          angle + side * 1.04,
          2.65 * Math.sin((Math.PI * (i + 4)) / 33) ** 0.8,
          2,
          Math.min(levels, 7),
          (i + 1) / 36,
          0.041,
        );
    }
  } else grow(null, -Math.PI / 2, 1, 0, levels, 0, 1.45 / (levels + 1));

  const end = Math.max(...nodes.map((b) => b.start + b.interval));
  const xs = [0, ...nodes.map((b) => b.x)],
    ys = [0, ...nodes.map((b) => b.y)];
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys);
  for (const b of nodes) {
    b.color = crystal
      ? `hsl(${172 + b.depth * 8} 95% ${80 - b.depth * 3}%)`
      : fern
        ? `hsl(${178 - b.depth * 11} 77% ${78 - b.depth * 3}%)`
        : `hsl(${268 + b.depth * 11 + 10 * Math.sin(b.phase)} 94% ${78 - b.depth * 1.7}%)`;
  }
  return (ctx, w, h, progress, time, rotation, cycle = 0) => {
    const scale = Math.min(
      (w * 0.81) / (right - left),
      (h * 0.565) / (bottom - top),
    );
    ctx.save();
    ctx.translate(w / 2, h * 0.442);
    const turn = rotation + (crystal ? time * 0.038 : 0);
    ctx.rotate(turn);
    const absCos = Math.abs(Math.cos(turn)),
      absSin = Math.abs(Math.sin(turn));
    const fit = crystal
      ? 1
      : Math.min(
          1,
          (w * 0.9) /
            (scale * ((right - left) * absCos + (bottom - top) * absSin)),
          (h * 0.61) /
            (scale * ((right - left) * absSin + (bottom - top) * absCos)),
        );
    ctx.scale(fit, fit);
    ctx.translate((-scale * (left + right)) / 2, (-scale * (top + bottom)) / 2);
    ctx.lineCap = "round";
    ctx.globalCompositeOperation = "lighter";
    const light = (progress * 0.96 + 0.04) * end;
    for (const b of nodes) {
      if (light <= b.start) continue;
      const amount = Math.min(1, (light - b.start) / b.interval);
      const a =
        b.angle +
        (crystal
          ? 0
          : 0.009 * b.depth * Math.sin(time * 1.2 + b.phase + cycle));
      const x = b.parent?.px ?? 0,
        y = b.parent?.py ?? 0;
      b.px = x + Math.cos(a) * scale * b.length * amount;
      b.py = y + Math.sin(a) * scale * b.length * amount;
      ctx.lineWidth = Math.max(
        0.65,
        Math.min(w, h) * (crystal ? 0.005 : 0.013) * 0.71 ** b.depth,
      );
      ctx.strokeStyle = b.color;
      ctx.globalAlpha = crystal ? 0.43 : 0.66;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(b.px, b.py);
      ctx.stroke();
      if (b.tip || amount < 1) {
        const size = Math.max(1.6, Math.min(w, h) * 0.004) * (b.tip ? 1 : 1.45);
        ctx.fillStyle = b.color;
        ctx.globalAlpha =
          amount * (0.55 + 0.3 * Math.sin(b.phase + time * 1.7 + 2 * cycle));
        ctx.beginPath();
        ctx.arc(b.px, b.py, size / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha *= 0.08;
        ctx.beginPath();
        ctx.arc(b.px, b.py, size * 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  };
}
