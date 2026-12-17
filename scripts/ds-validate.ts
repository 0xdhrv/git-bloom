import {
  realpathSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  existsSync,
} from "node:fs";
import { resolve, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import postcss from "postcss";
import { oklch } from "culori";
import type { ComponentMeta } from "./component.ts";
import { design, themePath, renderTheme } from "./ds-theme.ts";

const hook = process.argv.includes("--hook");
const read = (path: string) => readFileSync(path, "utf8");
const ui = (file: string) =>
  /^(web|pages|src)\/.*\.(css|html|[cm]?[jt]s)$/.test(file) &&
  !file.endsWith(".meta.ts");
const edited = new Set<string>();
if (hook) {
  const event = JSON.parse(readFileSync(0, "utf8"));
  const input = event.tool_input;
  const cwd = event.cwd ?? process.cwd();
  const paths = input?.file_path
    ? [input.file_path]
    : Array.from(
        String(input?.patch ?? input?.input ?? input ?? "").matchAll(
          /^\*\*\* (?:Update|Add|Delete) File: (.+)$/gm,
        ),
        (m) => m[1],
      );
  for (const item of paths) {
    const path = resolve(cwd, item);
    const file = relative(
      process.cwd(),
      existsSync(path) ? realpathSync(path) : path,
    );
    if (ui(file)) edited.add(file);
  }
  if (!edited.size) process.exit(0);
}
const theme = renderTheme();
if (!existsSync(themePath) || read(themePath) !== theme) {
  console.error(
    themePath +
      ":1 theme-drift Regenerate from DESIGN.md with npm run ds:theme.",
  );
  process.exit(hook ? 2 : 1);
}
const list = (dir: string) =>
  readdirSync(dir, { recursive: true, encoding: "utf8" }).map(
    (f) => dir + "/" + f,
  );
const components: ComponentMeta[] = [];
for (const file of (design.componentFolders as string[])
  .flatMap(list)
  .filter((f) => f.endsWith(".meta.ts"))) {
  components.push((await import(pathToFileURL(resolve(file)).href)).default);
}
const tokens = new Set<string>(design.runtimeProperties);
const colors = new Map<string, string[]>();
for (const [, name, value] of theme.matchAll(/^\s*--([\w-]+): (.*);$/gm)) {
  tokens.add(name);
  if (value.startsWith("#"))
    colors.set(value, [...(colors.get(value) ?? []), name]);
}
function suggestion(raw: string) {
  const color = oklch(raw);
  const roles = new Set<string>();
  if (color)
    for (const [value, names] of colors) {
      const ref = oklch(value)!;
      const angle = Math.abs((color.h ?? 0) - (ref.h ?? 0));
      if (
        (color.alpha ?? 1) === (ref.alpha ?? 1) &&
        Math.abs(color.l - ref.l) <= 0.02 &&
        Math.abs(color.c - ref.c) <= 0.02 &&
        Math.min(angle, 360 - angle) <= 10
      )
        for (const name of names) roles.add("var(--" + name + ")");
    }
  return roles.size === 0
    ? "Use a color role from DESIGN.md."
    : roles.size === 1
      ? "Use " + [...roles][0] + "."
      : "Choose by job from " + [...roles].join(", ") + ".";
}
const baselinePath = "ds-baseline.json";
const baseline: Record<string, number> = JSON.parse(read(baselinePath));
const counts: Record<string, number> = {};
const errors: string[] = [];
function check(file: string) {
  const source = read(file);
  function report(line: number, rule: string, text: string, message: string) {
    const key = JSON.stringify([file, rule, text.trim()]);
    counts[key] = (counts[key] ?? 0) + 1;
    if (counts[key] > (baseline[key] ?? 0))
      errors.push(file + ":" + line + " " + rule + " " + message);
  }
  function valueCheck(value: string, line: number, sourceText: string) {
    for (const [raw] of value.matchAll(
      /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|hwb|lab|lch|color)\([^)]*\)/gi,
    )) {
      report(
        line,
        "raw-color",
        sourceText,
        raw + " is a literal color. " + suggestion(raw),
      );
    }
    for (const [, name] of value.matchAll(/var\(\s*--([\w-]+)/g)) {
      if (Object.hasOwn(design.aliases, name))
        report(
          line,
          "deprecated-token",
          sourceText,
          "Replace --" + name + " with --" + design.aliases[name] + ".",
        );
      else if (!tokens.has(name))
        report(
          line,
          "unknown-token",
          sourceText,
          "Unknown --" + name + ". Choose a token in DESIGN.md.",
        );
    }
  }
  function css(text: string, start: number, meta?: ComponentMeta) {
    postcss.parse(text).walkDecls((d) => {
      const line = start + (d.source?.start?.line ?? 1) - 1;
      if (meta?.allowedStyles && !meta.allowedStyles.includes(d.prop))
        report(
          line,
          "style",
          d.toString(),
          meta.component +
            " disallows " +
            d.prop +
            ". Use a layout wrapper or " +
            meta.allowedStyles.join(", ") +
            ".",
        );
      valueCheck(d.value, line, d.toString());
    });
  }
  if (file.endsWith(".css")) return css(source, 1);
  const totals = new Map<string, number>();
  function visit(node: DefaultTreeAdapterMap["node"], offset: number) {
    if ("tagName" in node && node.sourceCodeLocation) {
      const loc = node.sourceCodeLocation;
      const line = offset + loc.startLine;
      const attrs = Object.fromEntries(
        node.attrs.map((a) => [a.name, a.value]),
      );
      const tag = node.tagName;
      const meta = components.find((c) => c.component === tag);
      const text = node.childNodes
        .filter((n) => "value" in n)
        .map((n) => ("value" in n ? n.value : ""))
        .join("")
        .trim();
      if (tag === "style") css(text, line);
      for (const c of components)
        if (c.replaces.includes(tag)) {
          const advice = c.whenNotToUse.find((a) =>
            a.when.includes("<" + tag + ">"),
          );
          report(
            line,
            "replace",
            tag,
            "Use " +
              c.component +
              " for <" +
              tag +
              ">. " +
              (advice ? advice.why + " " + advice.instead : c.example),
          );
        }
      const { maxLabelChars, maxPerView } = meta?.limits ?? {};
      if (
        maxLabelChars !== undefined &&
        node.childNodes.every((n) => n.nodeName === "#text") &&
        [...text].length > maxLabelChars
      )
        report(
          line,
          "label",
          text,
          "Shorten " + tag + " to " + maxLabelChars + " characters.",
        );
      if (maxPerView && attrs[maxPerView.prop] === maxPerView.value) {
        const count = (totals.get(tag) ?? 0) + 1;
        totals.set(tag, count);
        if (count > maxPerView.max)
          report(
            line,
            "limit",
            tag + " " + maxPerView.value,
            "Keep at most " +
              maxPerView.max +
              " " +
              maxPerView.value +
              " " +
              tag +
              " per file.",
          );
      }
      for (const name of ["fill", "stroke", "color"])
        if (attrs[name])
          valueCheck(attrs[name], line, name + "=" + attrs[name]);
      if (attrs.style)
        css(
          attrs.style,
          offset + (loc.attrs?.style.startLine ?? loc.startLine),
          meta,
        );
      for (const cls of (attrs.class ?? "").split(/\s+/).filter(Boolean)) {
        const at = offset + (loc.attrs?.class.startLine ?? loc.startLine);
        if (meta?.allowedClasses && !meta.allowedClasses.includes(cls))
          report(
            at,
            "class",
            tag + " " + cls,
            tag + " disallows " + cls + ". Put layout on a wrapper.",
          );
        else if (
          /(?:^|:)(?:bg|text|border|ring|fill|stroke|shadow|outline|from|to|via)-(?:[a-z]+-\d{2,3}|white|black)\b/.test(
            cls,
          )
        )
          report(
            at,
            "palette",
            cls,
            "Replace " + cls + " with a color role from DESIGN.md.",
          );
        else if (/-\[.+\]/.test(cls))
          report(
            at,
            "arbitrary",
            cls,
            "Replace " + cls + " with a named token.",
          );
      }
    }
    if ("childNodes" in node)
      for (const child of node.childNodes) visit(child, offset);
    if ("content" in node) visit(node.content, offset);
  }
  const markup = (html: string, offset: number) =>
    visit(parseFragment(html, { sourceCodeLocationInfo: true }), offset);
  if (file.endsWith(".html")) markup(source, 0);
  else {
    for (const m of source.matchAll(
      /(\x60|["'])(\s*<[a-z][\w-]*\b(?:(?!\1)[\s\S])*)\1/g,
    ))
      markup(m[2], source.slice(0, m.index).split("\n").length - 1);
    source.split("\n").forEach((s, i) => {
      if (/\.style[.(]|\.style\[|var\(--/.test(s)) valueCheck(s, i + 1, s);
    });
  }
}
const files = hook
  ? [...edited]
  : ["web", "pages", "src"].flatMap(list).filter(ui).sort();
for (const file of files)
  if (file !== themePath && existsSync(file)) check(file);
for (const [key, count] of Object.entries(baseline)) {
  const [file, rule, text] = JSON.parse(key);
  if (hook && !edited.has(file)) continue;
  const actual = counts[key] ?? 0;
  if (actual < count) {
    if (process.env.CI)
      errors.push(
        file +
          ":1 stale-baseline " +
          rule +
          " " +
          text +
          " was fixed. Run npm run ds:validate locally.",
      );
    else if (actual) baseline[key] = actual;
    else delete baseline[key];
  }
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(hook ? 2 : 1);
}
if (!process.env.CI) {
  const output = JSON.stringify(baseline, null, 2) + "\n";
  if (output !== read(baselinePath)) writeFileSync(baselinePath, output);
}
