import { dateRange } from "./history-options.js";
import { layout, sampleIndices } from "./layout.js";

export function fromDates(dates, title, seed = 2166136261, filters = {}) {
  if (Array.isArray(dates)) dates.sort((a, b) => a - b);
  else dates.sort();
  const { start, end } = dateRange(filters);
  let first = 0,
    last = dates.length;
  while (first < last && dates[first] < start) first++;
  while (last > first && dates[last - 1] >= end) last--;
  if (first === last) throw Error("No commits in this date range.");
  if (first || last < dates.length)
    dates = Array.isArray(dates)
      ? dates.slice(first, last)
      : dates.subarray(first, last);
  const count = new Uint32Array(dates.length + 1);
  const events = [];
  let lastDay;
  const indices = sampleIndices(dates.length);
  for (let i = 0; i < dates.length; i++) {
    seed = Math.imul(seed ^ dates[i], 16777619) >>> 0;
    const day = Math.floor(dates[i] / 86400);
    count[i + 1] = count[i] + Number(day !== lastDay);
    lastDay = day;
    if (i !== indices[events.length]) continue;
    const hash = Array.from({ length: 6 }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed >>> 24;
    });
    events.push({ start: i + 1, end: dates.length + 1, hash });
  }
  return { ...layout(dates, events, count), seed, title, mode: "active days" };
}

export async function readLog(file, progress) {
  const invalid =
    "Open a text file of Unix timestamps from git log --format=%ct.";
  // Bound memory even for malformed input containing millions of short tokens.
  const limit = 5_000_000;
  let dates = new Float64Array(Math.min(limit, Math.ceil(file.size / 10)));
  let length = 0,
    rest = "";
  function append(token) {
    if (!token) return;
    if (!/^\d{1,11}$/.test(token)) throw Error(invalid);
    if (length === limit)
      throw Error("Choose a log with up to 5 million commits.");
    if (length === dates.length) {
      const larger = new Float64Array(Math.min(limit, length * 2));
      larger.set(dates);
      dates = larger;
    }
    dates[length++] = Number(token);
  }
  const chunk = 512 * 1024;
  for (let offset = 0; offset < file.size; offset += chunk) {
    const text = await file.slice(offset, offset + chunk).text();
    const tokens = (rest + text).split(/\s+/);
    rest = tokens.pop();
    if (rest.length > 11) throw Error(invalid);
    for (const token of tokens) append(token);
    progress(Math.min(100, Math.floor((100 * (offset + chunk)) / file.size)));
  }
  append(rest);
  if (!length) throw Error(invalid);
  return dates.subarray(0, length);
}
