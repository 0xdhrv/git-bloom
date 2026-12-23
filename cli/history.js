import { mix } from "../dist/rhythm.js";
import { dateRange, milestones } from "../dist/history-options.js";
import { pathspecs, milestoneLabels } from "./filters.js";
import { layout } from "../dist/layout.js";
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { promisify } from "node:util";

const execute = promisify(execFile);

// Consume each log as it arrives. File names can contain newlines, so the
// change log uses NUL delimiters while the commit log uses one row per line.
async function readGit(repo, args, separator, consume) {
  const child = spawn("git", ["-C", repo, "--no-pager", ...args], {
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

export async function history(repo, ref, mode, options = {}) {
  const git = async (...args) =>
    (await execute("git", ["-C", repo, "--no-pager", ...args])).stdout.trim();
  const resolve = (rev) => {
    if (!rev.trim()) throw Error("Expected a nonempty Git revision.");
    return git("rev-parse", "--verify", "--end-of-options", rev + "^{commit}");
  };
  const head = await resolve(options.to ?? ref);
  const from = options.from === undefined ? null : await resolve(options.from);
  const { start, end } = dateRange(options);
  const paths = pathspecs(options);
  // Keep the full topological order for first-parent snapshots, even when
  // only commits touching selected paths should advance the clock.
  const touched = paths.length ? new Set() : null;
  if (touched)
    await readGit(
      repo,
      [
        "log",
        "--no-show-signature",
        "--no-notes",
        "--full-history",
        "--show-pulls",
        "--format=%H",
        head,
        "--",
        ...paths,
      ],
      "\n",
      (sha) => touched.add(sha),
    );
  let started = !from;
  const index = new Map();
  const dates = [];
  let seed = 2166136261;
  let previous;
  await readGit(
    repo,
    [
      "log",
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
      if (sha === from) started = true;
      if (
        !started ||
        +stamp < start ||
        +stamp >= end ||
        (touched && !touched.has(sha))
      ) {
        // Fold unselected changes into the next visible snapshot.
        index.set(Buffer.from(sha).toString(), -(dates.length + 1));
        return;
      }
      dates.push(+stamp);
      // Copy the ID so a substring cannot retain the entire output chunk.
      index.set(Buffer.from(sha).toString(), dates.length);
      // Preserve the original seed, which trimmed only the final padded subject.
      if (previous !== undefined) seed = mix(seed, previous);
      previous = row;
    },
  );
  touched?.clear();
  if (previous !== undefined) seed = mix(seed, previous.trimEnd());
  const total = dates.length;
  if (!started)
    throw Error("--from must be reachable from the ending revision.");
  if (!total) throw Error("No commits match the selected range and paths.");
  const active = new Map(),
    events = [],
    count = new Int32Array(total + 1);
  let commit, status;
  await readGit(
    repo,
    [
      "log",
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
      ...(mode === "extensions" && !paths.length
        ? [":(top,glob)extensions/*/package.json"]
        : paths),
    ],
    "\0",
    (record) => {
      if (!status) {
        const token = record.trim();
        if (token.startsWith("@")) commit = Math.abs(index.get(token.slice(1)));
        else status = token;
        return;
      }
      // Never trim a path or interpret a leading @ as a commit marker.
      if (
        commit > total ||
        (mode === "extensions" &&
          !/^extensions\/[^/]+\/package\.json$/.test(record))
      ) {
        status = undefined;
        return;
      }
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
  let growth,
    largest = 1;
  for (let i = 1; i <= total; i++) {
    // The opening snapshot can include files from before the selected range.
    if (i > 1 && count[i] > largest) {
      largest = count[i];
      growth = {
        commit: i,
        label: "+" + largest.toLocaleString("en-US") + " " + mode,
      };
    }
    count[i] += count[i - 1];
  }
  if (mode === "extensions" && !events.length)
    throw Error(
      "No extensions/*/package.json history found. Try --mode files.",
    );
  const visible =
    options.from ||
    options.since ||
    options.last ||
    options.until ||
    paths.length
      ? events.filter((event) => event.start < event.end)
      : events;
  const { frames, branches } = layout(dates, visible, count);
  const labels = await milestoneLabels(
    options.milestones ?? "auto",
    index,
    resolve,
    (consume) =>
      readGit(
        repo,
        [
          "for-each-ref",
          "--format=%(refname:strip=2) %(objectname) %(*objectname)",
          "refs/tags",
        ],
        "\n",
        consume,
      ),
  );

  return {
    frames,
    branches,
    milestones: milestones(frames, total, labels, growth),
    seed,
    total,
    items: count[total],
    mode,
    shallow: (await git("rev-parse", "--is-shallow-repository")) === "true",
  };
}
