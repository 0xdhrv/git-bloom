import { readFileSync } from "node:fs";

export function pathspecs({ path = [], exclude = [] }) {
  function spec(value, negative) {
    if (!value || value.startsWith("/") || value.split("/").includes(".."))
      throw Error("Use repository-relative paths for --path and --exclude.");
    return (negative ? ":(top,glob,exclude)" : ":(top,glob)") + value;
  }
  return [
    ...path.map((p) => spec(p, false)),
    ...exclude.map((p) => spec(p, true)),
  ];
}

export async function milestoneLabels(choice, index, resolve, tags) {
  if (choice === "none") return [];
  if (choice === "auto") return undefined;
  const labels = [];
  if (choice === "tags") {
    await tags((row) => {
      const [name, object, peeled] = row.split(" ");
      const commit = index.get(peeled || object);
      if (commit > 0) labels.push({ commit, label: name });
    });
    return labels;
  }
  const entries = JSON.parse(readFileSync(choice, "utf8"));
  if (!Array.isArray(entries))
    throw Error("Expected an array of {ref, label} milestones.");
  for (const entry of entries) {
    if (
      typeof entry?.ref !== "string" ||
      !entry.ref ||
      typeof entry.label !== "string" ||
      !entry.label.trim() ||
      /[\p{Cc}\p{Cf}]/u.test(entry.label)
    )
      throw Error("Each milestone needs a ref and a plain text label.");
    const commit = index.get(await resolve(entry.ref));
    if (commit > 0) labels.push({ commit, label: entry.label.trim() });
  }
  return labels;
}
