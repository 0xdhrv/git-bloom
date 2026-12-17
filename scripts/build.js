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
