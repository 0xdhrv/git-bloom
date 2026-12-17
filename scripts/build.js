import { buildPages } from "./pages.js";
import { build } from "esbuild";
import { copyFile, cp, readFile, rm, writeFile } from "node:fs/promises";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
await rm("dist", { recursive: true, force: true });
await cp("web", "dist", {
  recursive: true,
  filter: (path) => !path.endsWith(".meta.ts"),
});
await buildPages(version);
await build({
  entryPoints: ["src/ui.js", "src/encode.js"],
  outdir: "dist",
  bundle: true,
  format: "esm",
  minify: true,
});
for (const [source, target] of [
  [
    "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
    "Inter.woff2",
  ],
  ["@fontsource-variable/inter/LICENSE", "Inter-OFL.txt"],
  ["torph/dist/index.mjs", "torph.mjs"],
  ["torph/LICENSE", "torph-LICENSE.txt"],
  ["mediabunny/LICENSE", "mediabunny-LICENSE.txt"],
  ["@ui-sdk/web/LICENSE", "ui-LICENSE.txt"],
]) {
  await copyFile("node_modules/" + source, "dist/" + target);
}

// Ship only the terminal primitives we use. Keep the SDK out of the web app.
await build({
  stdin: {
    contents: `export {
      bindTerminal, colorDepthOf, createCanvas, createCells, createRenderer,
      createStyles, drawCanvas, truncate, widthOf, write
    } from "tui";`,
    resolveDir: process.cwd(),
  },
  platform: "node",
  target: "node20",
  format: "esm",
  bundle: true,
  minify: true,
  banner: {
    js: "// Generated subset of vercel-labs/tui. See tui-LICENSE.txt.",
  },
  outfile: "cli/tui-sdk.js",
});
await copyFile("node_modules/tui/LICENSE", "cli/tui-LICENSE.txt");
