import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

test("CLI and website show the package version", () => {
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));
  const cli = execFileSync(process.execPath, ["cli/run.js", "--version"], {
    encoding: "utf8",
  });
  assert.equal(cli.trim(), version);
  const page = readFileSync("dist/index.html", "utf8");
  assert.ok(page.includes(`<span>v${version}</span>`));
});

test("npm includes the executable, built app and skill without local files", () => {
  const [pkg] = JSON.parse(
    execFileSync("npm", ["pack", "--dry-run", "--ignore-scripts", "--json"], {
      encoding: "utf8",
    }),
  );
  const manifest = JSON.parse(readFileSync("package.json", "utf8"));
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
  assert.equal(pkg.id, `git-bloom@${manifest.version}`);
  assert.equal(lock.version, manifest.version);
  assert.equal(lock.packages[""].version, manifest.version);
  const paths = new Set(pkg.files.map((file) => file.path));
  for (const file of [
    manifest.bin["git-bloom"],
    "cli/terminal.js",
    "cli/filaments.js",
    "cli/isometric.js",
    "cli/tui-sdk.js",
    "cli/tui-LICENSE.txt",
    "LICENSE",
    "README.md",
    "dist/index.html",
    "dist/player.html",
    "dist/embed.html",
    "dist/embed.js",
    "dist/share.js",
    "dist/webp.js",
    "dist/sonnet.js",
    "dist/wallpaper.js",
    "dist/ui.js",
    "dist/encode.js",
    "dist/theme.css",
    "dist/OpenMono-OFL.txt",
    "dist/Inter-OFL.txt",
    "skills/git-bloom/SKILL.md",
  ]) {
    assert.ok(paths.has(file), `Missing from npm package: ${file}`);
  }
  for (const file of paths) {
    assert.match(
      file,
      /^(?:cli\/|dist\/|skills\/git-bloom\/|LICENSE$|README\.md$|package\.json$)/,
    );
    assert.doesNotMatch(file, /(?:^|\/)\.|\.(?:tgz|zip|tar|ts)$/);
  }
});
