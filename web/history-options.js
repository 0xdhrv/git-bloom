export const speeds = [0.25, 0.5, 1, 2, 4];

export function dateRange({ since, until, last } = {}, now = Date.now()) {
  function day(value) {
    const time = Date.parse(value + "T00:00:00Z");
    if (
      !/^\d{4}-\d\d-\d\d$/.test(value) ||
      !Number.isFinite(time) ||
      new Date(time).toISOString().slice(0, 10) !== value
    )
      throw Error("Use a valid UTC date in YYYY-MM-DD format.");
    return time / 1000;
  }
  if (last !== undefined) {
    if (
      since !== undefined ||
      until !== undefined ||
      !/^[1-9]\d{0,5}d$/.test(last)
    )
      throw Error(
        "Use --last Nd without --since or --until, for example --last 30d.",
      );
    const end = (Math.floor(now / 86400000) + 1) * 86400;
    return { start: end - parseInt(last, 10) * 86400, end };
  }
  const start = since === undefined ? -Infinity : day(since);
  const end = until === undefined ? Infinity : day(until) + 86400;
  if (start >= end)
    throw Error("The start date must be on or before the end date.");
  return { start, end };
}

// Several commits may arrive in one frame. Seek to the first frame containing
// the requested commit, including when the GitHub history is sampled.
export function milestones(frames, total, labels, growth) {
  const sampled = frames.at(-1)[1];
  if (!labels) {
    labels = [{ commit: 1, label: "First commit" }];
    for (let n = 100; n < total; n *= 10)
      labels.push({ commit: n, label: n.toLocaleString("en-US") + " commits" });
    if (growth) labels.push(growth);
    if (total > 1) labels.push({ commit: total, label: "Latest commit" });
  }
  let frame = 0;
  const marks = [];
  for (const { commit, label } of [...labels].sort(
    (a, b) => a.commit - b.commit,
  )) {
    const target = 1 + ((commit - 1) * (sampled - 1)) / Math.max(1, total - 1);
    while (frame < frames.length - 1 && frames[frame][1] < target) frame++;
    const text =
      sampled !== total && commit !== 1 && commit !== total
        ? "≈ " + label
        : label;
    if (marks.at(-1)?.frame === frame) marks.at(-1).label += " · " + text;
    else marks.push({ frame, label: text });
  }
  return marks;
}

export function currentMilestone(marks, frame) {
  const mark = marks.findLast((entry) => entry.frame <= frame);
  return mark && frame - mark.frame < 60 ? mark.label : "";
}
