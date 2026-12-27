// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { accessProblems, directionOf } from "../src/access.ts";
import { PALETTES, colorsOf, type PaletteName } from "../catalog/index.ts";
import { addImage, ogImage } from "../src/assets.ts";
import { contrast } from "../src/color.ts";
import { newProject } from "../src/new.ts";
import { roomFor } from "../src/pictures.ts";
import { doctor } from "../src/doctor.ts";
import { setting } from "../src/settings.ts";
import sharp from "sharp";

const page = (body: string, lang = ' lang="en"'): string => `<!doctype html><html${lang}><head><meta name="viewport" content="width=device-width"><title>Oak</title></head><body><main>${body}</main></body></html>`;
const codes = (html: string): string[] => accessProblems(html, "home").map((x) => x.code.slice("access.".length)).sort();

test("a good page has nothing to repair", () => {
  assert.deepEqual(codes(page(`<h1>Bikes &amp; more</h1><h2>Ask</h2><img src="a.png" alt="a bike"><img src="line.svg" alt="">
    <a href="/x"><svg aria-hidden="true"><path d="M0 0"/></svg>See all bikes</a><button aria-label="Menu"><svg><path d="M0"/></svg></button>
    <form><label for="n">Name</label><input id="n" name="n" aria-describedby="h"><p id="h">Your full name</p><label><input type="checkbox" name="ok">Yes</label><input type="hidden" name="k">
    <fieldset><legend>Bike</legend><label><input type="radio" name="b">Pine</label></fieldset>
    <p hidden aria-hidden="true"><label>Leave empty <input name="w" tabindex="-1"></label></p></form>
    <table><tr><th>Day</th></tr><tr><td>Monday</td></tr></table><script>if (1 < 2) { "<img>" }</script>`)), []);
});

test("each thing that shuts somebody out is found, and said once", () => {
  const h = "<h1>Oak</h1>";
  for (const [code, html] of Object.entries({
    language: page(h, ""), main: "<html lang=en><title>x</title><body><h1>x</h1></body></html>", top: page("<h2>Oak</h2>"), heading: page(`${h}<h2></h2>`), order: page(`${h}<h3>Deep</h3>`),
    picture: page(`${h}<img src="/a/bike.png">`), label: page(`${h}<input name="mail" placeholder="Email">`), name: page(`${h}<a href="/x"><svg><path d="M0"/></svg></a>`), vague: page(`${h}<a href="/x">Click here</a>`),
    keyboard: page(`${h}<div onclick="go()">Open</div>`), tabs: page(`${h}<button tabindex="3">Go</button>`), sound: page(`${h}<video autoplay src="a.mp4"></video>`), frame: page(`${h}<iframe src="https://maps.example"></iframe>`),
    table: page(`${h}<table><tr><td>1</td></tr></table>`), group: page(`${h}<fieldset><label><input type="radio" name="a">A</label></fieldset>`), lost: page(`${h}<button aria-controls="nowhere">Go</button>`), twice: page(`${h}<p id="a">1</p><p id="a">2</p>`),
    ghost: page(`${h}<div aria-hidden="true"><a href="/x">Hidden</a></div>`), zoom: page(h).replace("width=device-width", "width=device-width, user-scalable=no"), title: page(h).replace("<title>Oak</title>", ""),
  })) assert.deepEqual(codes(html), [code], code);
  const three = accessProblems(page(`${h}<img src="a"><img src="b"><img src="c">`), "home");
  assert.equal(three.length, 1); assert.match(three[0]!.what, /3 times/); assert.equal(three[0]!.level, "error");
});

test("the language is checked by its letters, and says which way it is read", () => {
  assert.deepEqual(codes(page("<h1>\u0645\u0631\u062d\u0628\u0627 \u0628\u0643\u0645</h1>")), ["language"]);
  assert.deepEqual(codes(page("<h1>\u0645\u0631\u062d\u0628\u0627 \u0628\u0643\u0645</h1>", ' lang="ar"')), []);
  assert.deepEqual([directionOf("ar"), directionOf("he"), directionOf("en"), directionOf("fr")], ["rtl", "rtl", "ltr", "ltr"]);
});

test("words can be read on every ground of every palette, and fields and focus can be seen", () => {
  const low: string[] = [];
  for (const name of Object.keys(PALETTES) as PaletteName[]) {
    const c = colorsOf(name) as unknown as Record<string, string>;
    for (const [ink, ground, least] of [["ink", "ground", 4.5], ["ink", "card", 4.5], ["ink", "soft", 4.5], ["faint", "ground", 4.5], ["faint", "card", 4.5], ["faint", "soft", 4.5], ["link", "ground", 4.5], ["link", "card", 4.5], ["link", "soft", 4.5], ["onMain", "main", 4.5], ["onSecond", "second", 4.5], ["onDeep", "deep", 4.5], ["deepFaint", "deep", 4.5], ["deepLink", "deep", 4.5], ["danger", "card", 4.5], ["field", "card", 3], ["ring", "ground", 3]] as const) {
      const n = contrast(c[ink]!, c[ground]!);
      if (n < least) low.push(`${name}: ${ink} on ${ground} ${n.toFixed(2)}`);
    }
  }
  assert.deepEqual(low, []);
});

test("what moves without an end can be stopped, and mistakes are said at their field", () => {
  const client = readFileSync(new URL("../runtime/client.ts", import.meta.url), "utf8"), footer = readFileSync(new URL("../template/views/components/site/Footer.scoot", import.meta.url), "utf8");
  assert.match(footer, /data-still hidden/); assert.match(client, /iterations === Infinity/);
  assert.match(client, /setAttribute\("aria-invalid", "true"\)/, "an empty aria-invalid means that all is well"); assert.doesNotMatch(client, /toggleAttribute\("aria-invalid"/);
});

test("every page has a picture for when it is shared: its own photo, shapes, or the file you made", async () => {
  const at = mkdtempSync(join(tmpdir(), "vbs-og-"));
  try {
    const p = newProject(join(at, "oak"), "static", false);
    p.save("src/data/brand.json", { name: "Oak Yard", tagline: "Bikes that run", description: "A bike workshop." });
    const page = { name: "rent", path: "/rent", title: "Rent a bike - Oak Yard Ajman", description: "Bikes for a day.", access: "guest" as const, menu: "Rent", brandOnly: false, sections: [{ id: "features", section: "features" }, { id: "faq", section: "faq" }] };
    p.savePage(page);
    const shapes = await ogImage(p, page, p.brand), { width, height } = await sharp(shapes).metadata();
    assert.deepEqual([width, height], [1200, 630]);
    assert.equal(roomFor(p, page), 1); assert.ok(doctor(p).some((x) => x.code === "page.plain"));
    await sharp({ create: { width: 900, height: 900, channels: 3, background: "#ff0000" } }).png().toFile(join(at, "red.png"));
    const name = await addImage(p, join(at, "red.png"), "a red wall");
    p.savePage({ ...page, sections: [{ id: "split", section: "split" }, { id: "faq", section: "faq" }] }); p.save("src/data/rent/split.json", { title: "Ride", text: "Take one.", image: name });
    const photo = await ogImage(p, p.page("rent")!, p.brand), [r, g] = [...await sharp(photo).extract({ left: 1000, top: 300, width: 1, height: 1 }).raw().toBuffer()];
    assert.ok(r! > 200 && g! < 60, "the photo stands on the right"); assert.ok(!doctor(p).some((x) => x.code === "page.plain"));
    p.write("public/images/og/rent.png", photo.subarray(0, 100)); assert.equal((await ogImage(p, page, p.brand)).length, 100, "a file of your own is left alone");
    setting(p, "lang", "ar"); assert.equal(p.config.lang, "ar"); assert.throws(() => setting(p, "lang", "klingonish-x"), /short name of a language/);
  } finally { rmSync(at, { recursive: true, force: true }); }
});
