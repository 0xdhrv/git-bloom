import { mix } from "../dist/rhythm.js";
import { layout } from "../dist/layout.js";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";

const execute = promisify(execFile);

export async function history(repo, ref, mode) {
  const git = async (...args) =>
    (
      await execute("git", ["-C", repo, "--no-pager", ...args], {
        encoding: "utf8",
        maxBuffer: 256 * 1024 * 1024,
      })
    ).stdout;
  const head = (
    await git("rev-parse", "--verify", "--end-of-options", ref + "^{commit}")
  ).trim();
  const commits = (
    await git(
      "log",
      "--no-show-signature",
      "--no-notes",
      "--topo-order",
      "--reverse",
      "--format=%ct %H %<(72,trunc)%s",
      head,
    )
  )
    .trim()
    .split("\n");
  const index = new Map();
  let seed = 2166136261;
  const dates = commits.map((row, i) => {
    const [stamp, sha] = row.split(" ", 2);
    seed = mix(seed, row);
    index.set(sha, i + 1);
    return +stamp;
  });
  const total = dates.length;
  const changes = (
    await git(
      "log",
      "--no-show-signature",
      "--reverse",
      "--first-parent",
      "--diff-merges=first-parent",
      "--no-renames",
      "--format=%x00@%H%x00",
      "--name-status",
      "-z",
      "--diff-filter=AD",
      head,
      "--",
      ...(mode === "extensions"
        ? [":(top,glob)extensions/*/package.json"]
        : []),
    )
  ).split("\0");
  const active = new Map(),
    events = [],
    count = new Int32Array(total + 1);
  let commit;
  for (let i = 0; i < changes.length; i++) {
    const token = changes[i].trim();
    if (!token) continue;
    if (token.startsWith("@")) {
      commit = index.get(token.slice(1));
      continue;
    }
    const path = changes[++i];
    if (token === "A") {
      const event = {
        start: commit,
        end: total + 1,
        hash: createHash("sha256").update(path).digest(),
      };
      active.set(path, event);
      events.push(event);
      count[commit]++;
    } else if (token === "D" && active.has(path)) {
      active.get(path).end = commit;
      active.delete(path);
      count[commit]--;
    }
  }
  for (let i = 1; i <= total; i++) count[i] += count[i - 1];
  if (mode === "extensions" && !events.length)
    throw Error(
      "No extensions/*/package.json history found. Try --mode files.",
    );
  const { frames, branches } = layout(dates, events, count);
  return {
    frames,
    branches,
    seed,
    total,
    items: count[total],
    mode,
    shallow:
      (await git("rev-parse", "--is-shallow-repository")).trim() === "true",
  };
}
