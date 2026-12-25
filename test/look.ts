// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

// For looking at designs: node test/look.ts <folder> <section>[/<design>] [palette] [setting=value …]
// Builds a site with one page for each design of the section, between two calm ones, into <folder>/dist/client.

import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { designsOf } from "../catalog/index.ts";
import { addImage } from "../src/assets.ts";
import { buildSite } from "../src/build.ts";
import { newProject } from "../src/new.ts";
import { Project } from "../src/project.ts";
import { setting } from "../src/settings.ts";
import { PICTURES, SAMPLES } from "./samples.ts";

const [folder = "", what = "features", palette = "ocean", ...more] = process.argv.slice(2);
const [section = "", only] = what.split("/");
if (existsSync(join(folder, "vbs.json"))) rmSync(folder, { recursive: true, force: true });
const p: Project = newProject(folder, "static", false);
p.save("src/data/brand.json", { name: "Blue Shelf", tagline: "Books", description: "A library in Ajman.", email: "hello@blueshelf.ae", phone: "+971 50 123 4567", address: "Park Street 4, Ajman" });
mkdirSync(join(folder, ".tmp"), { recursive: true });
for (const [i, name] of PICTURES.entries()) {
  const [a, b] = [["#c96f4a", "#f2c28b"], ["#2f6f73", "#9ed0c4"], ["#5b4b8a", "#d6b8e8"], ["#8a6d3b", "#efe0b5"], ["#34507a", "#b9d2ef"], ["#7a3447", "#efb9c6"]][i]!;
  writeFileSync(join(folder, ".tmp/x.svg"), `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><circle cx="${300 + i * 110}" cy="420" r="210" fill="#fff" fill-opacity=".35"/><path d="M0 640 Q400 ${480 + i * 20} 1200 660 V800 H0Z" fill="#000" fill-opacity=".25"/></svg>`);
  await sharp(join(folder, ".tmp/x.svg")).png().toFile(join(folder, `.tmp/${name}.png`));
  await addImage(p, join(folder, `.tmp/${name}.png`), `sample picture ${name}`, name);
}
rmSync(join(folder, ".tmp"), { recursive: true, force: true });
setting(p, "palette", palette);
for (const m of more) { const [name = "", value = ""] = m.split("="); setting(p, name, value); }
const names = only === undefined ? designsOf(section) : [only];
for (const [i, name] of (names.length === 0 ? [section] : names).entries()) {
  const page = i === 0 ? "home" : name;
  p.savePage({ name: page, path: i === 0 ? "/" : `/${name}`, title: `${section} ${name}`, description: "A page for looking at one design, between two calm sections of text.", access: "guest", menu: name, brandOnly: false, sections: [{ id: "above", section: "text" }, { id: section, section }, { id: "below", section: "text" }] });
  p.save(`src/data/${page}/above.json`, { ...SAMPLES["text"], title: "The section above" });
  p.save(`src/data/${page}/below.json`, { ...SAMPLES["text"], title: "The section below" });
  p.save(`src/data/${page}/${section}.json`, { ...SAMPLES[section], ...(names.length === 0 ? {} : { style: name }) });
}
await buildSite(p);
console.log(`${p.path("dist/client")}: ${names.map((n, i) => (i === 0 ? "/" : `/${n}`)).join(" ")}`);
