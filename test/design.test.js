import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

test("design checks reject drift, isolate edits and prune only locally", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "bloom-design-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const folder of ["web", "pages", "src"]) mkdirSync(join(cwd, folder));
  for (const file of [
    "package.json",
    "DESIGN.md",
    "web/theme.css",
    "web/ui-select.meta.ts",
  ])
    copyFileSync(file, join(cwd, file));
  const write = (name, value) => writeFileSync(join(cwd, name), value);
  const baseline = "ds-baseline.json";
  const key = JSON.stringify([
    "web/old.css",
    "deprecated-token",
    "color: var(--ink)",
  ]);
  write(baseline, JSON.stringify({ [key]: 1 }));
  const old = "p { color: var(--ink) }";
  write("web/old.css", old + old);
  write(
    "pages/new.html",
    '<ui-select class="extra" style="padding: 4px; color: #ff6900"></ui-select>',
  );
  const run = (status, file, ci = false) => {
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        import.meta.resolve("tsx"),
        resolve("scripts/ds-validate.ts"),
        ...(file ? ["--hook"] : []),
      ],
      {
        cwd,
        encoding: "utf8",
        env: { ...process.env, CI: ci ? "true" : "" },
        input: JSON.stringify({
          tool_input: { file_path: file && join(cwd, file) },
        }),
      },
    );
    assert.equal(result.status, status, result.stderr);
    return result.stderr;
  };
  const edited = run(2, "pages/new.html");
  assert.match(edited, /class ui-select/);
  assert.match(edited, /style ui-select/);
  assert.match(edited, /raw-color .*var\(--accent\)/);
  assert.doesNotMatch(edited, /deprecated-token/);
  write("pages/new.html", '<ui-select style="width: 100%"></ui-select>');
  assert.match(run(1), /deprecated-token/);
  write("web/old.css", "");
  assert.match(run(1, undefined, true), /stale-baseline/);
  assert.equal(JSON.parse(readFileSync(join(cwd, baseline)))[key], 1);
  run(0, "web/old.css");
  assert.deepEqual(JSON.parse(readFileSync(join(cwd, baseline))), {});
  write("web/theme.css", "");
  assert.match(run(1), /theme-drift/);
});
