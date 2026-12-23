import { mix } from "../dist/rhythm.js";
import { layout } from "../dist/layout.js";
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";

const execute = promisify(execFile);

// Consume each log as it arrives. File names can contain newlines, so the
// change log uses NUL delimiters while the commit log uses one row per line.
async function readLog(repo, args, separator, consume) {
  const child = spawn("git", ["-C", repo, "--no-pager", "log", ...args], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  let error,
    stderr = "";
  child.once("error", (err) => {
    error = err;
  });
  const closed = new Promise((resolve) => child.once("close", resolve));
  child.stderr.setEncoding("utf8").on("data", (text) => {
    stderr = (stderr + text).slice(-8192);
  });
  let rest = "";
  try {
    for await (const chunk of child.stdout.setEncoding("utf8")) {
      const records = (rest + chunk).split(separator);
      rest = records.pop();
      for (const record of records) consume(record);
    }
    if (rest) consume(rest);
    const code = await closed;
    if (error) throw error;
    if (code !== 0) throw Error(stderr.trim() || "Could not read Git history.");
  } finally {
    if (child.exitCode === null && !child.signalCode) child.kill();
  }
}

export async function history(repo, ref, mode) {
  const git = async (...args) =>
    (await execute("git", ["-C", repo, "--no-pager", ...args])).stdout.trim();
  const head = await git(
    "rev-parse",
    "--verify",
    "--end-of-options",
    ref + "^{commit}",
  );
  const index = new Map();
  const dates = [];
  let seed = 2166136261;
  let previous;
  await readLog(
    repo,
    [
      "--no-show-signature",
      "--no-notes",
      "--topo-order",
      "--reverse",
      "--format=%ct %H %<(72,trunc)%s",
      head,
    ],
    "\n",
    (row) => {
      const [stamp, sha] = row.split(" ", 2);
      dates.push(+stamp);
      // Copy the ID so a substring cannot retain the entire output chunk.
      index.set(Buffer.from(sha).toString(), dates.length);
      // Preserve the original seed, which trimmed only the final padded subject.
      if (previous !== undefined) seed = mix(seed, previous);
      previous = row;
    },
  );
  if (previous !== undefined) seed = mix(seed, previous.trimEnd());
  const total = dates.length;
  const active = new Map(),
    events = [],
    count = new Int32Array(total + 1);
  let commit, status;
  await readLog(
    repo,
    [
      "--no-show-signature",
      "--root",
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
    ],
    "\0",
    (record) => {
      if (!status) {
        const token = record.trim();
        if (token.startsWith("@")) commit = index.get(token.slice(1));
        else status = token;
        return;
      }
      // Never trim a path or interpret a leading @ as a commit marker.
      if (status === "A") {
        // Keep only the active path, not the log chunk it was sliced from.
        const path = Buffer.from(record);
        const event = {
          start: commit,
          end: total + 1,
          hash: createHash("sha256").update(path).digest(),
        };
        active.set(path.toString(), event);
        events.push(event);
        count[commit]++;
      } else if (status === "D" && active.has(record)) {
        active.get(record).end = commit;
        active.delete(record);
        count[commit]--;
      }
      status = undefined;
    },
  );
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
    shallow: (await git("rev-parse", "--is-shallow-repository")) === "true",
  };
}
