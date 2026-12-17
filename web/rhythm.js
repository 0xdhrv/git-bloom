// A rolling fingerprint lets messages influence the composition without
// storing the text or individual commit identifiers in the exported site.
export function mix(seed, text) {
  for (let i = 0; i < text.length; i++)
    seed = Math.imul(seed ^ text.charCodeAt(i), 16777619);
  return seed >>> 0;
}

export function randomSequence(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function activity(frames, bins) {
  const amounts = Array(bins).fill(0);
  for (let i = 0; i < frames.length; i++) {
    const bin = Math.floor((i * bins) / frames.length);
    amounts[bin] += frames[i][1] - (frames[i - 1]?.[1] ?? 0);
  }
  const peak = Math.log1p(Math.max(...amounts));
  return amounts.map((value) => Math.log1p(value) / peak);
}
