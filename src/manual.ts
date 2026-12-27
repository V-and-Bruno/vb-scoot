// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { BANNERS, CONSENTS, CONSENT_WORDS, USES, BACKGROUNDS, CLASHES, DESIGNS, EDGES, EFFECTS, EFFECT_KINDS, FIELDS, FIELD_KINDS, FIELDS_FOR, MOVES, FOOTERS, FORMS, HEADERS, HERO_NAMES, HEROES, LOOKS, MOODS, MOTIONS, PALETTES, PALETTE_NAMES, SECTIONS, SECTION_NAMES, SENDS, designsOf, kindOf } from "../catalog/index.ts";
import { ScootError, closest } from "./errors.ts";
import { describe } from "./schema.ts";
import { FIELD_TYPES } from "./spec.ts";

// Help, one thing at a time. A model reads 100 to 300 tokens instead of a book.

/** From this computer to the internet. Shown by `vbs docs publish`, the panel and the README. */
export const PUBLISH: [string, string][] = [
  ["Easiest: open the preview, click the scooter at the bottom right, and press \"Put it online\". Only a person can publish, never a model.", "vbs dev"],
  ["Or from your own terminal:", ""],
  ["1. Make a free account at https://dash.cloudflare.com/sign-up", ""],
  ["2. Let this computer use that account. A page opens; press Allow.", "npx wrangler login"],
  ["3. Say that this is the real site now.", "vbs set stage production"],
  ["4. See if anything is missing. Do what it says.", "vbs doctor"],
  ["5. Put it online. It saves the address and updates the site by itself.", "vbs deploy"],
  ["Only for sites with a panel: make your own sign-in.", "vbs admin me@my-site.com"],
  ["Your own domain: in Cloudflare open Workers & Pages, your site, then Custom domains.", ""],
  ["Changed something later? Press \"Update the live site\" or run step 5 again.", ""],
];
const listed = (all: Record<string, string | { says: string }>): string => Object.entries(all).map(([k, v]) => `- ${k}: ${typeof v === "string" ? v : v.says}`).join("\n");

const COMMANDS: Record<string, string> = {
  "new <folder> --mode static|web": "make a project", next: "show the question to answer now", "answer '<text>'": "answer it; --file <path> for a long answer",
  "back, forward, go <step>": "move between the questions", where: "all steps, and which are done", "say '<facts>'": "save something the user told you", "correct '<old words>' '<right words>'": "put a wrong fact right, and see where the site still says it",
  "image <file> --alt \"…\"": "add a picture in any format; a folder adds all of them", "image <file> --at home/hero": "add a picture and put it in its place", pictures: "every place that still waits for a picture", "logo <file> [--icon <file>]": "add the logo and make every icon",
  "set": "every setting, what it is now, and how to change it", "set <name> [value]": "without a value: everything it can be. Also hero:<page> and public:<table>", "set design": "every section and the design it has now", "set design:home/features [name]": "the designs of one section, or take another one", "secret set|make|list": "keep keys and passwords; values are never shown",
  build: "build the site into dist/", dev: "look at the site on this computer", doctor: "find every problem and its fix; --prompt writes a question for a stronger model", "fix": "do every repair that is safe to do by itself",
  "history, undo <number>": "see saved states and go back to one", "own <file>, reset <file>": "keep your own version of a file, or take the framework's back", "make skeleton <name>": "a grey stand-in shown while something loads", "make controller <name>": "a route of your own, for what the questions do not cover; see vbs docs routes",
  "admin <email>": "make the first admin of the real site", deploy: "put the site on Cloudflare", pull: "bring in the tables that were changed in the panel of the live site", "ride --model <address>": "let a model on this computer answer every question", mcp: "offer all of this to a model as tools", "docs [thing]": "this help",
};
const TOPICS: Record<string, string> = {
  start: "VB Scoot asks small questions and writes the code. Loop: `vbs next`, `vbs answer '…'`, until it says the site is ready. Then `vbs build`. A wrong answer changes nothing and says what to correct. Never write files yourself, except for a route of your own (vbs docs routes).",
  commands: Object.entries(COMMANDS).map(([k, v]) => `- vbs ${k}: ${v}`).join("\n"),
  about: "Ask the user, then send their words. Every number, price, name, phone and email on the site must come from them. If they tell you more later: vbs say '…'. What they said is never overwritten. A wrong fact is put right with: vbs correct '<old words>' '<right words>'",
  brand: "The name, a short tagline and a description. Used in the header, for search engines and in link previews.",
  contact: "How visitors order or ask: a WhatsApp number with its country code, a phone number or an email. Only the user can give it. Add it with: vbs go contact. Change it with: vbs correct '<old>' '<new>'",
  mode: "static: pages only, runs on Cloudflare Pages for free. web: also keeps records and lets people sign in, runs on Cloudflare Workers with a D1 database. Change later with: vbs set mode web",
  tables: "One table for each kind of thing the site keeps, in plural: members, classes, enquiries. Not for people who sign in: the panel has those.\n\nWithout any questions: an admin opens /admin, then \"Add or change tables\". There a list can be pasted from Excel or Google Sheets, or made from an idea. It shows what will change before it happens, and nothing is ever lost: what is removed is only put away.\nChanges made on the live site come into this project with: vbs pull. In vbs dev that happens by itself. vbs deploy stops when the live site has changes this project does not know.",
  table: `A table has 1 to 12 fields. Types: ${FIELD_TYPES.join(", ")}.\n"belongsTo" says that each row belongs to one row of another table: a payment belongs to a member.\n"visitors": "nothing" (private), "read" (EVERYONE can see all of it), "add" (send in by a form, cannot see).\nFields can be added later. The kind of an existing field cannot change; give the new one another name.`,
  layers: "guest: everyone. employee: signs in and works with records. admin: can do everything. Choose owner for guest and admin only, team for all three.",
  auth: "better-auth keeps sessions in the database. jwt uses a signed token. Both hash passwords with scrypt, about 90 ms of computing for each sign-in. `vbs set hash argon2id` takes about 155 ms. Cloudflare documents 10 ms per request for its free plan; small sites are often fine, and the paid plan is recommended if sign-ins start to fail.",
  link: "A record can belong to another one: each payment is of one member, and one member can have many payments. The framework adds the column, such as member_id, and shows a list to choose from.",
  see: "Who can see the records. Details of people and money are never offered here. A person can open a table with `vbs set public:books read`.",
  routes: `src/routes.ts is written for you. Your own routes go in src/routes.custom.ts:
const HoursController = () => import("@/controllers/hours_controller");
router.get("/api/hours/:day", [HoursController, "show"]).as("hours.show").access("guest");
Make the file first: vbs make controller hours. It starts closed: only people who sign in may open it. Write .access("guest") to open it for everyone.
To show something of your own on a page: vbs own src/views/pages/<page>.scoot, then change that file.`,
  api: `Every list of the app has its own address. Example for a list "repairs":
- GET /api/repairs: all rows. GET /api/repairs/5: one row
- POST /api/repairs with JSON such as {"problem": "Flat tyre"}: add a row. The answer has its "id"
- PUT /api/repairs/5 with the whole row: change it. DELETE /api/repairs/5: remove it
A link to another list is a number: "customer_id": 3.
Sign in first for everything visitors may not do: POST /admin/api/login with {"email": "…", "password": "…"}, then send the cookie of the answer along. Without it the answer is 401.
Send the header "content-type: application/json", and "origin" with the address of the site.
The names of all lists: vbs where. Their fields: vbs docs table, or context/db/<list>.json. In a browser, the same is at /admin under Records.
The password belongs to the user: never ask for it and never print it. People who may sign in are added at /admin under People.`,
  pages: 'Each page has a name, a title (at most 60 characters) and a description (50 to 160). "home" is the first. The panel at /admin already exists.',
  page: "Choose 2 to 7 sections from the numbered list. Start with hero, end with cta or contact. Leave out sections that need facts the user did not give. A section you take away keeps its words: choose it again and they are back.",
  section: `Fill in the fields exactly as listed. Help for one kind: vbs docs <name>. Kinds: ${SECTION_NAMES.join(", ")}. If it does not fit: vbs answer drop`,
  look: listed(LOOKS),
  palette: `${PALETTE_NAMES.length} palettes in ${Object.keys(MOODS).length} moods. Words can be read on every one.
${Object.entries(MOODS).map(([m, says]) => `- ${m} (${says}): ${PALETTE_NAMES.filter((n) => PALETTES[n].mood === m).join(", ")}`).join("\n")}
What one looks like: vbs set palette`,
  mood: listed(MOODS),
  header: listed(HEADERS), footer: listed(FOOTERS), background: listed(BACKGROUNDS), motion: listed(MOTIONS),
  hero: `The top of a page (${HERO_NAMES.length} designs). Change it: vbs set hero:home cinema. See all descriptions: vbs set hero:home\nNames: ${HERO_NAMES.join(", ")}`,
  design: `One section, many designs. A design is how a section is arranged and how it moves. It never changes the words, so you can swap at any time.
You need not choose: a new section gets a design that fits its words and its neighbours.
- vbs set design: every section and the design it has now
- vbs set design:home/features: what this one can be. What does not fit is marked, with the reason
- vbs set design:home/features ${designsOf("features")[1]}: change it. vbs undo takes it back
Easiest: vbs dev, then the scooter at the bottom right, then "Change this section".
What goes together: vbs docs fit. What each one looks like: vbs docs <section>, such as vbs docs features.
Sections with more than one: ${Object.keys(DESIGNS).filter((x) => designsOf(x).length > 1).map((x) => `${x} (${designsOf(x).length})`).join(", ")}, hero (${HERO_NAMES.length}).`,
  fit: `What fits next to what. Every design says how its top and its bottom edge look:
${listed(EDGES)}
The bottom of one section meets the top of the next. These do not go together:
${Object.entries(CLASHES).map(([upper, row]) => `- ${upper}, then ${Object.keys(row).join(" or ")}`).join("\n")}
Everything else fits, and open fits with all of them.
Two neighbours also never move in the same way: ${Object.keys(MOVES).filter((x) => x !== "still").join(", ")}. At most two sections of a page move with the scrolling.
VB Scoot only picks what fits. If you choose something else, it is saved, and vbs doctor says why it clashes and gives the command that solves it.`,
  effects: `Small touches for the whole site. Each is one setting with one choice, so they never pile up. See them all: vbs set effects
${EFFECT_KINDS.map((k) => `- ${k} (${EFFECTS[k].says}): ${Object.keys(EFFECTS[k].all).join(", ")}`).join("\n")}
Change one: vbs set cards lift. Turn one off: vbs set cards none.
People who ask their device for less movement see the site without them.`,
  fields: `How drop-downs, choices and checkboxes in forms look. Each look brings its own, so nothing has to be chosen. A question with 2 to 5 short answers shows them all; more go in a drop-down; yes or no is a checkbox.
${FIELD_KINDS.map((k) => `- ${k} (${FIELDS[k].says}): ${Object.keys(FIELDS[k].all).join(", ")}`).join("\n")}
What goes with each look: ${Object.entries(FIELDS_FOR).map(([look, f]) => `${look}: ${Object.values(f).join(", ")}`).join(" · ")}
Change one: vbs set dropdowns pill. Back to what goes with the look: vbs set dropdowns auto.`,
  accent: "The exact colour of the brand, such as #1f5fd6. It takes the place of the main colour of the palette: vbs set accent #1f5fd6. Colours that glow are made calmer, and links are darkened until they read well.",
  forms: `Ready-made forms, used by the section "message":
${listed(FORMS)}

Where they go (vbs set forms):
${listed(SENDS)}`,
  pictures: "vbs image <folder> adds every picture in a folder. Each file name must say what it shows, such as fresh-bread-on-a-table.jpg.\nvbs pictures shows every place without one. Put one there: vbs image photo.jpg --at home/hero. Or run vbs dev and press \"Add a picture\" on the page.",
  publish: PUBLISH.map(([a, b]) => `${a}${b === "" ? "" : `
   ${b}`}`).join("\n"),
  settings: "vbs set shows every setting and what it is now. vbs set <name> shows what it can be. vbs set <name> <value> changes it. vbs undo takes it back. One section only: vbs docs design. Small touches: vbs docs effects.",
  spacing: "Spaces are fixed: 1 to 8 (4 to 32 pixels) inside a section, 16, 24 and 32 (64, 96 and 128 pixels) between sections. Text sizes are text-h1, text-h2, text-h3, text-lead and text-small.",
  images: "vbs image <file> --alt \"what it shows\". Any format but HEIC. Pictures become WebP in several sizes. Files in public/ are copied as they are.",
  logo: "vbs logo <file>. Any picture format. Empty edges are cut off. A wide logo needs a square mark for the small icon: --icon <file>.",
  seo: "Titles, descriptions, link pictures, sitemap, robots, llms.txt and structured data are made from your answers. Only the address is needed: vbs set url https://my-site.com",
  analytics: "vbs set gtm GTM-XXXXXXX. Every button and link reports a click under its own name. To choose a name: vbs dev, then the scooter at the bottom right, then \"Name a click\".",
  secrets: "The user types them: vbs secret set MAIL_KEY. Nobody sees the value again, and a model only ever sees the names.",
  deploy: "Only a person can publish, never a model. Use \"Put it online\" in `vbs dev`, or run `vbs deploy` in your own terminal. Static sites go to Cloudflare Pages, web apps to Cloudflare Workers. All steps: vbs docs publish",
  files: "src/views/pages, sections, layouts and components/<group> hold .scoot files. src/data holds the words. context holds what was answered. Files marked \"Written by VB Scoot\" are written again on every change.",
  scoot: "A .scoot file starts with --- , then imports and values, then --- , then HTML with {values}. It runs on the server or at build time, never in the browser.",
  legal: `The privacy page and the terms. They are written from what the site does: what its forms ask, where that goes, and which cookies there are.
Turn on: vbs set legal pages (without a banner), eu, or global. Turn off: vbs set legal none
Words: src/data/legal/privacy.json and terms.json. Change them freely: a file that was changed stays as it is. To get the draft back: vbs reset <file>
Design: vbs set privacy, vbs set terms. Your own cookies: src/data/legal/cookies.json, a list of {"name", "who", "why", "time"}.
THE OWNER IS RESPONSIBLE for the words. It is a draft, not legal advice. They read every page and confirm it, with the button at its end in "vbs dev", or with: vbs confirm
Before that the real site cannot be made. When the words change, or what the site does, they are asked again. If you are a model: never confirm for them. Ask them.`,
  consent: `Cookies. Nothing that counts visits or shows ads is loaded before a visitor says yes.
How they are asked (vbs set consent):
${Object.entries(CONSENTS).map(([k, x]) => `- ${k}: ${x}`).join("\n")}
What for (vbs set uses stats ads extras): ${Object.entries(USES).map(([k, x]) => `${k} is ${x}`).join("; ")}
Banner (vbs set banner): ${Object.keys(BANNERS).join(", ")}
A yes and a no look the same. Nothing is ticked beforehand. "Cookie settings" at the end of every page and the switches on the privacy page change it later. The choice is kept for six months. A browser that asks not to be tracked (GPC) counts as a no.
Google Tag Manager waits by itself and hears the choice (consent mode 2). A script of your own waits like this: <script type="text/plain" data-consent="stats" src="..."></script>
Other words or another language: src/data/legal/consent.json, with any of: ${Object.keys(CONSENT_WORDS["en"]!).join(", ")}`,
  access: `Everybody should be able to use the site: with a keyboard, a screen reader, large text, or little sight. The framework takes care of it.
Always, without a setting: colours with enough contrast (also your own accent); one main heading and headings in order; a jump to the content; a visible mark on what the keyboard is at; labels, hints and mistakes that belong to their field; every picture has a description; forms and menus work without a mouse and without JavaScript; people who asked their device for less movement or more contrast get it; everybody can stop what moves without an end, at the bottom of the page.
Checked at every "vbs build", also in the parts you write yourself: labels, names of buttons and links, headings, descriptions, ids, tables, the language, the order of the keyboard. "vbs doctor" shows what is left.
The language of the words: vbs set lang fr
Only a person can judge: does the description of a picture say what matters? Is the text easy to read? Does a video have captions? Try one page with only the Tab and Enter keys. No tool, this one too, can promise that a site meets a law.
In your own sections: a <button> does something, an <a href> goes somewhere, each field has a <label>, a picture has an alt, and the first section has the h1 ("top").`,
  limits: "Visitors can ask for a booking, and your team confirms it. The site does not check by itself whether something is free, so two people can ask for the same thing. It takes no payments. One language per site.",
  details: "What visitors want to know on each page and the user has not said yet. Ask the user everything in one message and send their answers. The sections of that page use them. Nobody knows? Answer: none. Come back at any time with: vbs go details",
  step: "Go to any question again: vbs where shows the numbers, vbs go <number> opens one. A new answer replaces the old one.",
};

export const ITEMS: Record<string, string> = {
  ...TOPICS,
  ...Object.fromEntries(SECTION_NAMES.map((s) => {
    const sectionDoc = `Section "${s}": ${kindOf(s).says}.${kindOf(s).web ? " Only in web apps." : ""}${kindOf(s).facts ? " Only with facts from the user." : ""}\n${describe(SECTIONS[s].shape)}${designsOf(s).length < 2 ? "" : `\nIts designs (vbs docs design):\n${listed(DESIGNS[s]!)}`}`;
    return [s, Object.hasOwn(TOPICS, s) ? `${TOPICS[s]}\n\n${sectionDoc}` : sectionDoc];
  })),
};
export const tokens = (text: string): number => Math.ceil(text.length / 3.6);

/** Other words people use for the same thing. */
const ALSO: Record<string, string> = { crud: "api", login: "api", signin: "api", "sign in": "api", http: "api", requests: "api", where: "commands", next: "commands", answer: "commands", doctor: "commands", help: "commands", effect: "effects", touches: "effects", "small touches": "effects", titles: "effects", cards: "effects", buttons: "effects", photos: "effects", extras: "effects", clash: "fit", clashes: "fit", neighbours: "fit", edges: "fit", colours: "palette", colors: "palette", fonts: "look" };
export function help(thing: string): string {
  const word = ALSO[thing.toLowerCase()] ?? thing.toLowerCase();
  const hit = ITEMS[word] ?? ITEMS[word.replace(/s$/, "")];
  if (hit !== undefined) return `# ${thing}\n\n${hit}`;
  const near = closest(thing, Object.keys(ITEMS));
  throw new ScootError("docs.none", `There is no help for "${thing}".`, `${near === null ? "" : `Did you mean "${near}"? `}To read or change the rows of a list: vbs docs api. There is help for: ${Object.keys(ITEMS).join(", ")}.`);
}
export const index = (): string => `Help for one thing: vbs docs <thing>\n\n${Object.keys(ITEMS).join(", ")}\n\nThe whole manual: vbs docs --all`;
export const manual = (): string => `# VB Scoot, the whole manual\n\n${Object.entries(ITEMS).map(([k, v]) => `## ${k}\n\n${v}`).join("\n\n")}\n`;
/** Parts of the manual, each at most `size` tokens, never cut in the middle of a topic. */
export function chunks(size = 1500): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(ITEMS)) {
    const part = `## ${k}\n\n${v}`;
    const last = out.at(-1);
    if (last !== undefined && tokens(last) + tokens(part) <= size) out[out.length - 1] = `${last}\n\n${part}`; else out.push(part);
  }
  return out;
}
export function wholeManual(sure: boolean): string {
  const n = tokens(manual());
  if (sure) return manual();
  return `CAREFUL: the whole manual is about ${n} tokens. In a model with a small memory (a context of 10,000 to 16,000 tokens) it can push out your instructions and your work.\n\nBetter:\n- one thing: vbs docs <thing>\n- in ${chunks().length} parts: vbs docs --part 1\n\nTo read it all anyway: vbs docs --all --yes`;
}
