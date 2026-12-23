// Pick both endpoints without accumulating floating-point stride errors.
export function sampleIndices(length) {
  const size = Math.min(length, 4800);
  return Array.from({ length: size }, (_, i) =>
    size === length ? i : Math.round((i * (length - 1)) / (size - 1)),
  );
}

export function layout(dates, events, count) {
  const total = dates.length;
  // Blend calendar time with commit order. A long dormant interval
  // can consume at most half the timeline. Preserve topological order
  // across merges and clock skew without sorting the file events.
  let latest = dates[0];
  for (const date of dates) latest = Math.max(latest, date);
  const span = latest - dates[0];
  let n = 1,
    stamp = dates[0];
  const frames = Array.from({ length: 1186 }, (_, i) => {
    const progress = i / 1185;
    while (n < total) {
      const next = Math.max(stamp, dates[n]);
      const rank = n / (total - 1);
      const arrival = span ? (rank + (next - dates[0]) / span) / 2 : rank;
      if (arrival > progress) break;
      stamp = next;
      n++;
    }
    return [stamp, n, count[n]];
  });
  // Keep short repositories in the same camera space as long histories.
  const palette = [
    [255, 48, 67],
    [255, 115, 63],
    [250, 50, 122],
    [159, 74, 255],
    [67, 126, 255],
    [45, 226, 242],
    [88, 243, 179],
    [105, 97, 254],
    [245, 53, 99],
    [255, 67, 64],
  ];
  const branches = [];
  for (const j of sampleIndices(events.length)) {
    const { start, end, hash } = events[j];
    const noise = (k) => hash[k] / 127.5 - 1;
    const s = (24870 * start) / total;
    const a =
      s * 0.00116 +
      1.9 * Math.sin(s * 0.00067) +
      0.45 * Math.sin(s * 0.0027) +
      noise(0) * 0.29 +
      (hash[1] < 60 ? Math.PI : 0);
    const r =
      (2700 + 800 * Math.sin(0.0017 * s) + 530 * Math.cos(0.0031 * s)) *
      (1 + 0.32 * noise(2)) *
      (1 - Math.exp(-s / 3100)) *
      (1 + 0.56 * Math.min(1, s / 8800));
    const c = Math.max(0, Math.min(8.99, s / 3000 + 0.15 * noise(3))),
      k = Math.floor(c);
    const rgb = palette[k].map(
      (v, i) => ((v + (palette[k + 1][i] - v) * (c - k)) / 255) ** 1.6,
    );
    branches.push(
      [
        start,
        end,
        a,
        r,
        0.66 * Math.sin(s * 0.0017) + 0.42 * noise(4),
        0.32 * Math.cos(s * 0.0013) + 0.3 * noise(5),
        ...rgb,
      ].map((x) => +x.toFixed(4)),
    );
  }
  return { frames, branches, normalized: true };
}
