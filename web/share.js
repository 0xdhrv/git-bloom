import { loadHistory, repository } from "./github.js";
import { dateRange, speeds } from "./history-options.js";
import { fromDates } from "./timeline.js";

// The GitHub loader accepts clone URLs, so escape the suffix of names that
// themselves end in .git before sending them back through the parser.
function remote(repo) {
  return /\.git$/i.test(repo) ? repo + ".git" : repo;
}

export function sharedRequest(params) {
  const input = params.get("repo");
  if (!input) throw Error("Add a public GitHub repository to the link.");
  repository(input);
  const filters = {};
  for (const key of ["since", "until", "path", "ref"]) {
    if (params.get(key)) filters[key] = params.get(key);
  }
  dateRange(filters);
  const speed = Number(params.get("speed"));
  return { input, filters, speed: speeds.includes(speed) ? speed : 1 };
}

export async function publicTimeline(input, signal, progress, filters) {
  const { repo, dates, total, seed, head } = await loadHistory(
    input,
    signal,
    progress,
    filters,
  );
  const data = fromDates(dates, repo, seed);
  data.repo = repo;
  data.ref = head;
  data.filters = filters;
  if (total > dates.length) {
    data.mode = "sampled days";
    data.total = total;
  }
  return data;
}

// Serialize only public source settings, never the log, geometry or local title.
export function shareLinks(origin, data, { theme, sound, speed }) {
  if (!data.repo || !data.ref)
    throw Error("Only public GitHub histories can be shared.");
  const url = new URL("/", origin);
  const params = url.searchParams;
  params.set("repo", remote(data.repo));
  params.set("ref", data.ref);
  for (const key of ["since", "until", "path"]) {
    if (data.filters?.[key]) params.set(key, data.filters[key]);
  }
  params.set("theme", theme);
  params.set("sound", sound || "none");
  params.set("speed", String(speed));
  const link = url.href;
  url.pathname = "/embed";
  const src = url.href.replaceAll("&", "&amp;");
  const embed =
    '<iframe src="' +
    src +
    '" title="Git Bloom history" width="100%" height="480" loading="lazy" style="border:0" allowfullscreen></iframe>';
  return { link, embed };
}
