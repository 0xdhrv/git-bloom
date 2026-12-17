export const themes = {
  classic: "Classic",
  pixelated: "Pixels",
  loops: "Loops",
  stars: "Stars",
  ink: "Ink",
  aurora: "Aurora",
  orbit: "Orbit",
  ember: "Ember",
  sunflower: "Sunflower",
  helix: "Helix",
  rings: "Rings",
  canopy: "Canopy",
  fern: "Fern",
  crystal: "Crystal",
};

// Keep a strand's position stable as other files appear and disappear.
export function drawPattern(
  ctx,
  theme,
  strands,
  n,
  time,
  rotation,
  width,
  height,
  cycle = 0,
) {
  const radius = Math.min(width * 0.42, height * 0.295);
  const count = strands.length;
  const spin = rotation + time * 0.12;
  const rows = Math.ceil(Math.sqrt(count / Math.PI));
  const spacing = radius / (rows + 1);
  ctx.save();
  ctx.translate(width / 2, height * 0.445);
  ctx.lineCap = "round";
  ctx.globalCompositeOperation = "source-over";
  for (let i = 0; i < count; i++) {
    const s = strands[i];
    if (s.start > n) break;
    if (s.end <= n) continue;
    const growth = Math.min(1, (time - s.born) / 0.45);
    const u = (i + 0.5) / count;
    ctx.fillStyle = ctx.strokeStyle = s.color;
    ctx.globalAlpha = growth;
    ctx.beginPath();
    if (theme === "sunflower") {
      const angle = i * Math.PI * (3 - Math.sqrt(5)) + spin;
      const r = radius * Math.sqrt(u);
      const size = Math.min(radius * 0.095, radius / Math.sqrt(count));
      const pulse = 0.85 + 0.15 * Math.sin(18 * u - time * 2 - 2 * cycle);
      ctx.ellipse(
        r * Math.cos(angle),
        r * Math.sin(angle),
        size * pulse * growth,
        size * 0.46,
        angle + 0.55,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    } else if (theme === "rings") {
      const row = Math.floor(Math.sqrt(i / Math.PI));
      const first = Math.ceil(Math.PI * row ** 2);
      const end = Math.min(count, Math.ceil(Math.PI * (row + 1) ** 2));
      const step = (Math.PI * 2) / (end - first);
      const angle =
        (i - first) * step +
        row * 1.3 +
        0.14 * (Math.sin(row + cycle) - Math.sin(row)) +
        spin * (row % 2 ? 1 : -1);
      ctx.lineWidth = spacing * 0.43;
      ctx.arc(0, 0, spacing * (row + 1), angle, angle + step * 0.52 * growth);
      ctx.stroke();
    } else {
      const phase =
        u * Math.PI * 5 +
        spin * 3 +
        0.24 * (Math.sin(u * 8 + cycle) - Math.sin(u * 8));
      const x = Math.cos(phase) * radius * 0.65 * growth;
      const y = (2 * u - 1) * height * 0.29;
      const z = Math.sin(phase);
      const dot = Math.max(1, Math.min(5, radius / Math.sqrt(count)));
      ctx.lineWidth = dot * 0.65;
      ctx.globalAlpha *= Math.min(0.65, 45 / count);
      ctx.moveTo(-x, y - z * radius * 0.12);
      ctx.lineTo(x, y + z * radius * 0.12);
      ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.globalAlpha = growth * (0.65 + side * z * 0.35);
        ctx.beginPath();
        ctx.arc(
          side * x,
          y + side * z * radius * 0.12,
          dot * (1 + side * z * 0.3),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  }
  ctx.restore();
}
