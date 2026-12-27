// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { createRequire } from "node:module";
import sharp, { type Sharp } from "sharp";
import { Resvg } from "@resvg/resvg-js";
import { compile } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";
import { LOOKS, colorsOf, type Colors, type LookName } from "../catalog/index.ts";
import { contrast, readable, textOn } from "./color.ts";
import { ScootError } from "./errors.ts";
import { HOME, hash, type Project } from "./project.ts";
import type { Brand, PageSpec } from "./spec.ts";

const need = createRequire(join(HOME, "package.json"));
export const packageFile = (name: string, file: string): string => join(need.resolve(`${name}/package.json`), "..", file);
export const slug = (text: string): string => text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);

// ---- pictures the user gives ----
async function open(file: string): Promise<Sharp> {
  if (!existsSync(file)) throw new ScootError("image.none", `There is no file ${JSON.stringify(basename(file))} at this place.`, "Check the path. In most terminals you can drag the file into the window to get it.");
  const image = sharp(readFileSync(file), { density: 300, limitInputPixels: 100_000_000 });
  await image.metadata().catch(() => { throw new ScootError("image.format", `${basename(file)} is not a picture this can read.`, "Use a PNG, JPG, WebP, AVIF, GIF, TIFF or SVG file.", { why: "iPhone photos in HEIC format must be exported as JPG first." }); });
  return image;
}
/** Take in a picture: turned upright, at most 2400 pixels wide, in a format every browser and tool reads. @returns its name */
export async function addImage(p: Project, file: string, alt: string, wanted?: string): Promise<string> {
  if (alt.trim().length < 3) throw new ScootError("image.alt", "The picture needs a description.", "Say in a few words what it shows. People who cannot see it hear this.", { run: `vbs image ${JSON.stringify(basename(file))} --alt "two people lifting weights"` });
  const image = await open(file);
  const { hasAlpha } = await image.metadata();
  const made = image.rotate().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true });
  const data = await (hasAlpha ? made.png() : made.jpeg({ quality: 88 })).toBuffer();
  const images = p.images;
  const base = slug(wanted ?? basename(file, extname(file))) || "image";
  let name = base;
  for (let i = 2; images[name] !== undefined && wanted === undefined; i += 1) name = `${base}-${i}`;
  const target = `src/assets/images/${name}.${hasAlpha ? "png" : "jpg"}`;
  p.write(target, data);
  p.save("src/data/images.json", { ...images, [name]: { file: target, alt: alt.trim().slice(0, 160) } });
  return name;
}
/** What a picture shows, from the name of its file; null when the name says nothing, such as IMG_2041.jpg. */
export function sayOf(file: string): string | null {
  const says = basename(file, extname(file)).replace(/[-_.]+/g, " ").replace(/\b(?:img|dsc|image|photo|picture|screenshot|whatsapp|pxl|copy|final)\b|\d+/gi, "").replace(/\s+/g, " ").trim();
  return says.split(" ").filter((w) => /[a-z]{3}/i.test(w)).length < 2 ? null : says;
}
/** Why addFolder left a file out, and what to do. */
export const whyLeft = (file: string): string => (/\.hei[cf]$/i.test(file) ? "Save it as JPG first. This kind cannot be read here." : sayOf(file) === null ? 'Its name does not say what it shows. Rename it, such as "fresh-bread-on-a-table.jpg", or add it with --alt.' : "60 pictures at a time. Put the rest in a folder of their own.");
/** Take in a whole folder of pictures. The name of a file is its description, so it must say something. */
export async function addFolder(p: Project, folder: string): Promise<{ added: string[]; skipped: string[] }> {
  const added: string[] = [], skipped: string[] = [];
  const all = readdirSync(folder);
  for (const [i, file] of all.filter((f) => /\.(?:png|jpe?g|webp|avif|gif|tiff?|svg)$/i.test(f)).entries()) {
    const says = sayOf(file);
    if (i >= 60 || says === null) skipped.push(file); else added.push(await addImage(p, join(folder, file), says));
  }
  for (const file of all.filter((f) => /\.hei[cf]$/i.test(f))) skipped.push(file);
  return { added, skipped };
}
/** Take in a logo in any format: empty edges are cut off, and every size of icon is made from it. */
export async function addLogo(p: Project, file: string, icon?: string): Promise<string[]> {
  const says: string[] = [];
  const clean = async (path: string): Promise<Buffer> => (await open(path)).rotate().trim().png().toBuffer().catch(async () => (await open(path)).png().toBuffer());
  const logo = await clean(file);
  const { width = 0, height = 0 } = await sharp(logo).metadata();
  if (Math.max(width, height) < 128) says.push(`The logo is small (${width} by ${height} pixels). It may look blurry; a larger file or an SVG is better.`);
  if (width / height > 6 || height / width > 1.5) says.push("The logo is very long. A mark that is closer to a square reads better in small places.");
  p.write("src/assets/brand/logo.png", await sharp(logo).resize({ height: 256, width: 1024, fit: "inside", withoutEnlargement: true }).png().toBuffer());
  const mark = icon === undefined ? logo : await clean(icon);
  p.write("src/assets/brand/icon.png", await sharp(mark).resize({ width: 448, height: 448, fit: "contain", background: "#00000000" }).extend({ top: 32, bottom: 32, left: 32, right: 32, background: "#00000000" }).png().toBuffer());
  if (icon === undefined && width / height > 1.6) says.push('The logo is wide, so the small browser icon is hard to read. If you have a square mark, add it: vbs logo <file> --icon <square file>');
  return says;
}

export interface Built { src: string; srcset: string; width: number; height: number; alt: string }
const text = (value: string): string => value.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const FONTS = ["400Regular/Inter_400Regular.ttf", "700Bold/Inter_700Bold.ttf"].map((f) => packageFile("@expo-google-fonts/inter", f));
const draw = (svg: string, width: number): Buffer => new Resvg(svg, { fitTo: { mode: "width", value: width }, font: { fontFiles: FONTS, loadSystemFonts: false, defaultFontFamily: "Inter" } }).render().asPng();

export async function buildImages(p: Project, out: (file: string, data: string | Uint8Array) => void): Promise<{ images: Record<string, Built>; logo: Built | null }> {
  const cached = async (key: string, make: () => Promise<Buffer>): Promise<Buffer> => {
    const file = `.vbs/cache/${key}`;
    if (p.has(file)) return readFileSync(p.path(file));
    const data = await make();
    p.write(file, data);
    return data;
  };
  const images: Record<string, Built> = {};
  for (const [name, { file, alt }] of Object.entries(p.images)) {
    if (!p.has(file)) throw new ScootError("image.lost", `The picture "${name}" is missing.`, `Put it back at ${file}, or add it again.`, { where: file, run: `vbs image <file> --name ${name} --alt ${JSON.stringify(alt)}` });
    const data = readFileSync(p.path(file));
    const { width = 0, height = 0 } = await sharp(data).metadata();
    const key = hash(data);
    const widths = [...new Set([480, 960, 1600].filter((w) => w < width).concat(Math.min(width, 1600)))];
    const set: string[] = [];
    for (const w of widths) {
      const target = `images/${name}-${key}-${w}.webp`;
      out(target, await cached(`${name}-${key}-${w}.webp`, () => sharp(data).resize({ width: w }).webp({ quality: 80 }).toBuffer()));
      set.push(`/${target} ${w}w`);
    }
    const w = widths.at(-1)!;
    images[name] = { src: `/images/${name}-${key}-${w}.webp`, srcset: set.join(", "), width: w, height: Math.round((height * w) / width), alt };
  }
  const has = p.has("src/assets/brand/icon.png");
  const icon = has ? readFileSync(p.path("src/assets/brand/icon.png")) : draw(letterIcon(p.brand.name, colorsOf(p.config.palette, p.config.accent).main), 512);
  for (const [name, size] of [["favicon", 48], ["icon-180", 180], ["icon-512", 512]] as const) {
    // Phones put a black square behind see-through icons, so the big ones get the page colour.
    const made = sharp(icon).resize(size, size);
    out(`images/brand/${name}.png`, await (size > 100 ? made.flatten({ background: colorsOf(p.config.palette).ground }) : made).png().toBuffer());
  }
  let logo: Built | null = null;
  if (p.has("src/assets/brand/logo.png")) {
    const data = readFileSync(p.path("src/assets/brand/logo.png"));
    const { width = 1, height = 1 } = await sharp(data).metadata();
    out("images/brand/logo.png", data);
    logo = { src: "/images/brand/logo.png", srcset: "", width, height, alt: p.brand.name };
  }
  return { images, logo };
}
const letterIcon = (name: string, accent: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${accent}"/><text x="32" y="45" font-family="Inter" font-weight="700" font-size="38" text-anchor="middle" fill="${textOn(accent)}">${text([...name.trim()][0]?.toUpperCase() ?? "?")}</text></svg>`;

/** The name of the business stands above the title already, so "Rent a bike - Oak Yard Ajman" says only "Rent a bike". */
const shortTitle = (title: string, brand: string): string => { const parts = title.split(/\s+[-–—|]\s+/).filter((x) => !x.toLowerCase().includes(brand.toLowerCase())); return parts.length > 0 ? parts.join(" – ") : title; };
/** The picture shown when someone shares a page: its own photo when it has one, else shapes in the colours of the site. A file you put at public/images/og/<page>.png is used as it is. */
export async function ogImage(p: Project, page: PageSpec, brand: Brand): Promise<Buffer> {
  const own = `public/images/og/${page.name}.png`;
  if (p.has(own)) return readFileSync(p.path(own));
  const { deep: ground, onDeep: ink, deepFaint: faint, second, main: accent } = colorsOf(p.config.palette, p.config.accent);
  const photo = page.sections.map((s) => /"image\d?":"([^"]+)"/.exec(JSON.stringify(p.content(page.name, s.id) ?? {}))?.[1]).map((name) => (name === undefined ? undefined : p.images[name]?.file)).find((file) => file !== undefined && p.has(file));
  const beside = photo === undefined ? null : (await sharp(readFileSync(p.path(photo))).resize({ width: 480, height: 630, fit: "cover", position: "attention" }).flatten({ background: ground }).jpeg({ quality: 85 }).toBuffer()).toString("base64");
  const title = shortTitle(page.title, brand.name), room = beside === null ? 760 : 590, size = title.length > 60 ? 48 : title.length > 34 || beside !== null ? 58 : 76;
  const lines: string[] = [];
  for (const w of title.split(/\s+/)) { const last = lines.at(-1); if (last !== undefined && (last.length + w.length + 1) * size * 0.56 <= room) lines[lines.length - 1] = `${last} ${w}`; else lines.push(w); }
  const shown = lines.slice(0, 5), top = 340 - ((shown.length - 1) * size * 1.15) / 2, tagline = brand.tagline.length * 14 > room ? `${brand.tagline.slice(0, Math.floor(room / 14)).replace(/\s+\S*$/, "")} …` : brand.tagline;
  const logo = p.has("src/assets/brand/icon.png") ? `<image x="80" y="64" width="72" height="72" href="data:image/png;base64,${readFileSync(p.path("src/assets/brand/icon.png")).toString("base64")}"/>` : "";
  const side = beside === null ? `<circle cx="1120" cy="60" r="230" fill="${accent}"/><circle cx="1010" cy="620" r="120" fill="${second}"/>` : `<image x="720" y="0" width="480" height="630" href="data:image/jpeg;base64,${beside}"/><rect x="712" width="8" height="630" fill="${second}"/>`;
  return draw(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="${ground}"/>${side}<rect y="614" width="1200" height="16" fill="${second}"/>${logo}<text x="${logo === "" ? 80 : 172}" y="112" font-family="Inter" font-weight="700" font-size="34" fill="${ink}">${text(brand.name)}</text>${shown.map((l, i) => `<text x="80" y="${top + i * size * 1.15}" font-family="Inter" font-weight="700" font-size="${size}" fill="${ink}">${text(l)}</text>`).join("")}<text x="80" y="556" font-family="Inter" font-size="28" fill="${faint}">${text(tagline)}</text></svg>`, 1200);
}

// ---- styles ----
const FONT_FILE: Record<string, string> = { Inter: "inter", Fraunces: "fraunces", "Space Grotesk": "space-grotesk", Manrope: "manrope", Outfit: "outfit", "Playfair Display": "playfair-display", "Bricolage Grotesque": "bricolage-grotesque", "DM Sans": "dm-sans" };
const TOKENS = `@theme inline {
  --color-background: var(--background); --color-foreground: var(--foreground); --color-card: var(--card); --color-card-foreground: var(--foreground); --color-popover: var(--card); --color-popover-foreground: var(--foreground);
  --color-primary: var(--primary); --color-primary-foreground: var(--primary-foreground); --color-secondary: var(--muted); --color-secondary-foreground: var(--foreground); --color-muted: var(--muted); --color-muted-foreground: var(--muted-foreground);
  --color-accent: var(--muted); --color-accent-foreground: var(--foreground); --color-destructive: var(--destructive); --color-border: var(--border); --color-input: var(--input); --color-ring: var(--ring); --color-link: var(--link); --color-second: var(--second, var(--primary)); --color-second-foreground: var(--second-foreground, var(--primary-foreground));
  --color-sidebar: var(--sidebar, var(--muted)); --color-sidebar-foreground: var(--foreground); --color-sidebar-primary: var(--primary); --color-sidebar-primary-foreground: var(--primary-foreground); --color-sidebar-accent: var(--sidebar-accent, var(--card)); --color-sidebar-accent-foreground: var(--foreground); --color-sidebar-border: var(--border); --color-sidebar-ring: var(--ring);
  --radius-sm: calc(var(--radius) * 0.6); --radius-md: calc(var(--radius) * 0.8); --radius-lg: var(--radius); --radius-xl: calc(var(--radius) * 1.4);
  --font-sans: var(--font-body), system-ui, sans-serif;
}
/* The one width of the page. Header, page top, sections and footer all stand in it, so their edges line up. */
@utility wrap { width: min(100% - 2rem, 72rem); margin-inline: auto; @media (width >= 48rem) { width: min(100% - 4rem, 72rem); } }
@utility text-mega { font: var(--weight, 700) clamp(2.75rem, 1.4rem + 6vw, 6rem) / 1 var(--font-heading), system-ui, sans-serif; letter-spacing: -0.03em; text-wrap: balance; }
@utility text-h1 { font: var(--weight, 700) clamp(2.25rem, 1.6rem + 2.8vw, 3.75rem) / 1.08 var(--font-heading), system-ui, sans-serif; letter-spacing: -0.02em; text-wrap: balance; }
@utility text-h2 { font: var(--weight, 700) clamp(1.75rem, 1.4rem + 1.5vw, 2.5rem) / 1.15 var(--font-heading), system-ui, sans-serif; letter-spacing: -0.015em; text-wrap: balance; }
@utility text-h3 { font: 600 1.25rem / 1.3 var(--font-heading), system-ui, sans-serif; }
@utility text-lead { font-size: clamp(1.0625rem, 1rem + 0.3vw, 1.25rem); line-height: 1.6; text-wrap: pretty; }
@utility text-small { font-size: 0.875rem; line-height: 1.5; }
@layer base { * { border-color: var(--border); } html { scroll-behavior: smooth; scroll-padding-top: 4rem; } html[data-header="floating"] { scroll-padding-top: 5.5rem; } @media (width >= 48rem) { html[data-header="center"] { scroll-padding-top: 7rem; } } body { background: var(--background); color: var(--foreground); font-family: var(--font-body), system-ui, sans-serif; line-height: 1.6; -webkit-font-smoothing: antialiased; } :focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; } summary::-webkit-details-marker { display: none; } [data-wrong] { font-size: 0.9375rem; font-weight: 600; color: var(--destructive); } [aria-invalid="true"]:not([type="radio"], [type="checkbox"]) { border-color: var(--destructive); } @media (prefers-contrast: more) { :root { --muted-foreground: var(--foreground); --border: var(--input); } :focus-visible { outline-width: 4px; } a { text-decoration: underline; } } @media (forced-colors: active) { [data-button], button { border: 1px solid ButtonText; } [data-fx], [data-backdrop] { display: none; } } @media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } } }`;
const IMPORTS = '@import "tailwindcss" source(none);\n@import "tw-animate-css";\n@custom-variant dark (&:is(.dark *));\n';

async function tailwind(css: string, folders: string[]): Promise<string> {
  const compiler = await compile(IMPORTS + css, { base: HOME, onDependency: () => undefined });
  const scanner = new Scanner({ sources: folders.map((base) => ({ base, pattern: "**/*.{scoot,tsx,ts}", negated: false })) });
  return compiler.build(scanner.scan());
}
const vars = (v: Record<string, string>): string => Object.entries(v).map(([k, x]) => `--${k}: ${x};`).join(" ");
/** The colours of the page, and of the two bands that stand out. Inside a band the same names mean the colours of that band. */
function grounds(c: Colors): { page: string; deep: string; main: string } {
  const strong = [c.main, c.second].find((x) => contrast(x, c.deep) >= 3) ?? readable(c.second, c.deep, 3);
  const onMain = c.onMain, veil = (t: number): string => `color-mix(in srgb, ${onMain} ${t}%, ${c.main})`;
  const words = { "card-foreground": "var(--foreground)" };
  return {
    page: vars({ background: c.ground, foreground: c.ink, card: c.card, muted: c.soft, "muted-foreground": c.faint, border: c.line, input: c.field, primary: c.main, "primary-foreground": c.onMain, link: c.link, second: c.second, "second-foreground": c.onSecond, deep: c.deep, ring: c.ring, destructive: c.danger }),
    deep: vars({ background: c.deep, foreground: c.onDeep, card: c.deepCard, muted: c.deepCard, "muted-foreground": c.deepFaint, border: c.deepLine, input: readable(c.deepLine, c.deep, 3), primary: strong, "primary-foreground": textOn(strong), link: c.deepLink, ring: "#ffffff", destructive: "#ff8a80", ...words }),
    main: vars({ background: c.main, foreground: onMain, card: veil(0), muted: veil(0), "muted-foreground": onMain, border: veil(32), input: onMain, primary: onMain, "primary-foreground": textOn(onMain), link: onMain, ring: onMain, destructive: onMain, ...words }),
  };
}
export function siteVars(p: Project): string {
  const l = LOOKS[p.config.look as LookName];
  const c = colorsOf(p.config.palette, p.config.accent), white = textOn(c.main);
  return `${grounds(c).page} --banner-deep: ${c.deep}; --banner-on-deep: ${c.onDeep}; --banner-deep-faint: ${c.deepFaint}; --banner-deep-link: ${c.deepLink}; --banner-main: ${c.main}; --banner-on-main: ${white}; --radius: ${l.radius}; --font-body: "${l.font}"; --font-heading: "${l.heading}"; --weight: ${l.weight};`;
}
/** Bands with colours of their own. */
export function bandCss(p: Project): string {
  const { deep, main } = grounds(colorsOf(p.config.palette, p.config.accent));
  const own = "background-color: var(--background); color: var(--foreground);";
  return `@utility on-deep { ${deep} ${own} }\n@utility on-main { ${main} ${own} }`;
}
export async function siteCss(p: Project, out: (file: string, data: Uint8Array) => void): Promise<string> {
  const l = LOOKS[p.config.look as LookName];
  const faces = [...new Set<string>([l.font, l.heading])].map((font) => {
    const id = FONT_FILE[font]!;
    out(`assets/${id}.woff2`, readFileSync(packageFile(`@fontsource-variable/${id}`, `files/${id}-latin-wght-normal.woff2`)));
    return `@font-face { font-family: "${font}"; src: url("/assets/${id}.woff2") format("woff2"); font-weight: 100 900; font-display: swap; }`;
  });
  const own = p.has("src/views/styles/custom.css") ? p.text("src/views/styles/custom.css") : "";
  return tailwind(`${faces.join("\n")}\n:root { ${siteVars(p)} }\n${TOKENS}\n${bandCss(p)}\n${["parts", "lists", "media", "titles", "cards", "buttons", "photos", "extras", "more", "fields", "consent"].map((f) => readFileSync(join(HOME, "template/effects", `${f}.css`), "utf8")).join("\n")}
${p.config.extras === "fade" && p.config.motion !== "none" ? "@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }" : ""}
${["animations", "backgrounds"].map((f) => p.has(`src/views/styles/${f}.css`) ? p.text(`src/views/styles/${f}.css`) : "").join("\n")}\n${own}`, [join(HOME, "template/designs"), join(HOME, "template/legal"), p.path("src/views"), join(HOME, "runtime")]);
}
/** The panel wears the colours and the type of VB Harness. */
export async function adminCss(out: (file: string, data: Uint8Array) => void): Promise<string> {
  out("assets/inter.woff2", readFileSync(packageFile("@fontsource-variable/inter", "files/inter-latin-wght-normal.woff2")));
  return tailwind(`@font-face { font-family: Inter; src: url("/assets/inter.woff2") format("woff2"); font-weight: 100 900; font-display: swap; }
:root { --background: #14161a; --foreground: #f1f2f4; --card: #1d2026; --muted: #262a32; --muted-foreground: #b3b7c0; --border: #30343d; --input: #6d7380; --primary: #a58bff; --primary-foreground: #171717; --link: #c3b1ff; --ring: #a58bff; --destructive: #f0776c; --sidebar: #0f1114; --sidebar-accent: #1d2026; --radius: 8px; --font-body: Inter; --font-heading: Inter; color-scheme: dark; }
${TOKENS}
@utility bg-blend { background-image: linear-gradient(115deg, #7fd4ff, #a58bff 52%, #ff9ed2); }`, [join(HOME, "runtime"), join(HOME, "template/ui")]);
}
