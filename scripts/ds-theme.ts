import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parse } from "yaml";

type Values = Record<string, string>;
const front = readFileSync("DESIGN.md", "utf8").split(/^---\s*$/m)[1];
export const design = parse(front);
export const themePath = "web/theme.css";

function resolveColor(value: string, seen = new Set<string>()): string {
  if (typeof value !== "string" || seen.has(value))
    throw Error("Invalid color reference " + value);
  if (value.startsWith("#")) return value;
  seen.add(value);
  const path = value.match(/^\{(colors\.[\w.-]+)\}$/)?.[1];
  if (!path) throw Error("Invalid color " + value);
  return resolveColor(
    path.split(".").reduce((group, key) => group?.[key], design),
    seen,
  );
}
const colors = (group: Values): Values =>
  Object.fromEntries(
    Object.entries(group).map(([key, value]) => [key, resolveColor(value)]),
  );
const block = (selector: string, values: Values) =>
  selector +
  " {\n" +
  Object.entries(values)
    .map(([name, value]) => "  --" + name + ": " + value + ";")
    .join("\n") +
  "\n}\n";
export function renderTheme() {
  const { colors: c, shadows: s } = design;
  const root: Values = {
    ...colors(c.light),
    ...colors(c.player),
    "shadow-raised": s.light,
    "shadow-panel": s.player,
    ...design.spacing,
  };
  for (const [key, value] of Object.entries(c))
    if (typeof value === "string" && key !== "primary")
      root[key] = resolveColor(value);
  for (const [key, value] of Object.entries<string>(design.rounded))
    root["radius-" + key] = value;
  for (const [key, styles] of Object.entries<Values>(design.typography))
    for (const [property, value] of Object.entries(styles))
      root[
        key +
          "-" +
          property.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase())
      ] = value;
  for (const [key, motion] of Object.entries<Values>(design.motion)) {
    root["motion-" + key] = motion.duration;
    if (motion.timingFunction) root["ease-" + key] = motion.timingFunction;
  }
  for (const [old, name] of Object.entries<string>(design.aliases)) {
    if (!Object.hasOwn(root, name)) throw Error("Unknown alias target " + name);
    root[old] = "var(--" + name + ")";
  }
  let css =
    "/* Generated from DESIGN.md by npm run ds:theme. */\n" +
    block(":root", root);
  css += block(':root[data-mode="dark"]', {
    ...colors(c.dark),
    "shadow-raised": s.dark,
  });
  css += block(":root[data-theme]", { "accent-text": "var(--accent)" });
  css += block(':root[data-theme="ink"]', {
    ...colors(c.ink),
    "accent-text": resolveColor(c.light["accent-text"]),
    "shadow-panel": s.ink,
  });
  for (const [theme, color] of Object.entries(colors(c.canvas)))
    css += block(`:root[data-theme="${theme}"]`, { "surface-canvas": color });
  return css;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  writeFileSync(themePath, renderTheme());
