import { dateRange } from "./history-options.js";
import { mix } from "./rhythm.js";
export function repository(value) {
  // Only strip one recognized GitHub remote prefix. SSH is an input
  // format here, never a transport or an authentication mechanism.
  const path = value
    .trim()
    .replace(
      /^(?:git@github\.com:|ssh:\/\/git@(?:github\.com(?::22)?|ssh\.github\.com:443)\/|(?:https?:\/\/)?(?:www\.)?github\.com\/)/i,
      "",
    );
  const match = path.match(
    /^([a-z0-9][a-z0-9-]{0,38})\/([a-z0-9_.-]{1,104})\/?(?:[?#].*)?$/i,
  );
  const name = match?.[2].replace(/\.git$/i, "");
  if (!name || name.length > 100 || /^\.+$/.test(name))
    throw Error("Enter a public GitHub HTTPS or SSH link, or owner/repo.");
  return match[1] + "/" + name;
}
export async function loadHistory(input, signal, progress, filters = {}) {
  const { start, end } = dateRange(filters);
  const repo = repository(input);
  const endpoint = "https://api.github.com/repos/" + repo + "/commits";
  const dates = [];
  let seed = 2166136261;
  let pages = 1,
    total = 0,
    remaining = 60,
    head = filters.ref;
  async function read(page) {
    signal.throwIfAborted();
    const url = new URL(endpoint);
    url.searchParams.set("per_page", "100");
    url.searchParams.set("page", page);
    if (Number.isFinite(start))
      url.searchParams.set("since", new Date(start * 1000).toISOString());
    if (Number.isFinite(end))
      url.searchParams.set("until", new Date((end - 1) * 1000).toISOString());
    if (filters.path) url.searchParams.set("path", filters.path);
    if (head) url.searchParams.set("sha", head);
    const r = await fetch(url, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (r.status === 404)
      throw Error("Repository not found. Check the URL and public access.");
    if (r.status === 422)
      throw Error("GitHub could not find the requested revision or history.");
    if (r.status === 409) throw Error("This repository has no commits yet.");
    if ([403, 429].includes(r.status))
      throw Error(
        "GitHub limited this request. Try again later or open a local file.",
      );
    if (!r.ok)
      throw Error("GitHub could not load this history. Try a local file.");
    remaining = Number(r.headers.get("x-ratelimit-remaining") ?? 60);
    const entries = await r.json();
    if (!entries.length) throw Error("No commits found.");
    if (page === 1) {
      head = entries[0].sha;
      const last = r.headers.get("link")?.match(/<([^>]+)>;\s*rel="last"/);
      if (last) pages = Number(new URL(last[1]).searchParams.get("page"));
    }
    if (page === pages) total = (pages - 1) * 100 + entries.length;
    for (const entry of entries) {
      seed = mix(seed, entry.sha + (entry.commit.message ?? "").slice(0, 128));
      dates.push(Date.parse(entry.commit.committer.date) / 1000);
    }
  }
  await read(1);
  if (pages > 1 && remaining < 1)
    throw Error("GitHub request limit reached. Open a local file instead.");
  const budget = Math.min(12, pages, remaining + 1);
  for (let i = 1; i < budget; i++) {
    progress(i + 1, budget);
    await read(1 + Math.round(((pages - 1) * i) / (budget - 1)));
  }
  return { repo, dates, total, seed, head };
}
