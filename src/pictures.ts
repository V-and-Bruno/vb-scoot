// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import { heroOf, picturesIn } from "../catalog/index.ts";
import { ScootError, choose } from "./errors.ts";
import type { Project } from "./project.ts";
import { isObject, type Json } from "./schema.ts";
import { label, type PageSpec } from "./spec.ts";
import { kindOfPage } from "./guide/ask.ts";

/** A place on a page that could show a picture and does not. `at` is what `vbs image … --at` takes. */
export interface Place { at: string; page: string; section: string; field: string; says: string; /** what kind of picture looks good there */ fits: string }
const NTH = ["the picture", "the second picture", "the third picture"];

/** Sections whose items each show a picture, and the designs of them that show none. */
const WITH_PICTURES = new Set(["products", "process", "rooms", "cases", "portfolio", "spaces", "fleet", "properties", "experts", "materials", "lineup", "itinerary"]);
/** Every section with a place for a picture, whatever its design. */
export const PICTURED = new Set([...WITH_PICTURES, "owner", "team", "beforeafter", "video", "recipe", "special"]);
const BARE = new Set(["cases/cards", "lineup/poster", "itinerary/line", "itinerary/undefined"]);

/** Small models and people both ask: which picture, and how large? */
const fitsIn = (kind: string): string => (kind === "hero" ? "a wide photo, at least 1600 pixels across" : kind === "team" || kind === "experts" || kind === "owner" ? "a photo of the face, at least 600 pixels across" : kind === "beforeafter" ? "the same view before and after, at least 1000 pixels across" : "a clear photo, at least 1000 pixels across");

/** The picture fields of one section, by its design: "image", "image2", "items.0.image". */
function fieldsOf(kind: string, content: Json, design: string | undefined): { field: string; says: string }[] {
  if (kind === "hero") {
    const h = heroOf(String(content["style"] ?? design ?? ""));
    if (h.media === undefined && h.photo === undefined) return [];
    return NTH.slice(0, picturesIn(h)).map((says, i) => ({ field: i === 0 ? "image" : `image${i + 1}`, says }));
  }
  if (kind === "split" || kind === "owner") return [{ field: "image", says: kind === "owner" ? "the photo of the owner" : NTH[0]! }];
  if (kind === "beforeafter") return [{ field: "image", says: "the picture from before" }, { field: "image2", says: "the picture from after" }];
  // A video of your own shows its first moment; one from another site needs a picture.
  if (kind === "video") return String(content["video"]).startsWith("/") ? [] : [{ field: "image", says: "the picture in front of the video" }];
  if (kind === "recipe" || kind === "special") return kind === "special" && content["style"] === "ticket" ? [] : [{ field: "image", says: NTH[0]! }];
  if (WITH_PICTURES.has(kind) && !BARE.has(`${kind}/${String(content["style"])}`) && Array.isArray(content["items"])) return content["items"].map((x, i) => ({ field: `items.${i}.image`, says: `the picture of ${isObject(x) ? String(x["name"] ?? x["title"]) : `number ${i + 1}`}` }));
  if (kind === "team" && Array.isArray(content["items"])) return content["items"].map((x, i) => ({ field: `items.${i}.image`, says: `the photo of ${isObject(x) ? String(x["name"]) : `person ${i + 1}`}` }));
  return [];
}
const read = (content: Json, field: string): unknown => field.split(".").reduce<unknown>((v, k) => (Array.isArray(v) ? v[Number(k)] : isObject(v) ? v[k] : undefined), content);

export function pictureFields(p: Project): (Place & { filled: boolean })[] {
  return p.pages.flatMap((page) => page.sections.flatMap((s) => {
    const content = p.content(page.name, s.id);
    if (content === null) return [];
    return fieldsOf(s.section, content, s.design).map(({ field, says }) => ({ at: `${page.name}/${s.id}${field === "image" ? "" : `/${field}`}`, page: page.name, section: s.id, field, says: `${says} in "${label(s.id.replaceAll("-", "_"))}" on the page "${page.name}"`, fits: fitsIn(s.section), filled: read(content, field) !== undefined }));
  }));
}
export const missingPictures = (p: Project): Place[] => pictureFields(p).filter((x) => !x.filled);

/** Put a picture that is already in the project in its place. */
export function putPicture(p: Project, at: string, name: string): string {
  const all = pictureFields(p);
  if (all.length === 0) throw new ScootError("place.none", "No section of this site shows a picture.", "Choose a design with a picture first.", { run: "vbs set hero" });
  const goal = all.find((x) => x.at === choose(at.trim(), all.map((y) => y.at), "place"))!;
  const content = structuredClone(p.content(goal.page, goal.section)!);
  const keys = goal.field.split("."), last = keys.pop()!;
  (keys.reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], content) as Json)[last] = name;
  p.save(`src/data/${goal.page}/${goal.section}.json`, content);
  return goal.says;
}

/** Sections that show something to look at by themselves, besides those with a place for a picture. */
export const SHOWS = new Set(["gallery", "logos", "partners", "chart", "map"]);
/** How many pictures suit a page of this size: none on a short one, one or two on a longer one. */
export function roomFor(p: Project, page: PageSpec, sections = page.sections.map((s) => s.section)): number {
  const kind = kindOfPage(p, page);
  if (kind === "team" || page.short === true) return 0;
  return sections.length >= 5 ? 2 : sections.length >= (kind === "contact" ? 3 : 2) ? 1 : 0;
}
