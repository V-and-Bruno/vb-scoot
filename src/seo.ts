// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Brand, PageSpec } from "./spec.ts";
import type { Json } from "./schema.ts";
import { warning, type Problem } from "./errors.ts";

/** Everything search engines and link previews need for one page. */
export function seoOf(brand: Brand, page: PageSpec, contents: Record<string, Json>, url: string | null, home: string, lang = "en"): { title: string; description: string; url: string | null; image: string | null; noindex: boolean; schema: unknown } {
  const base = url?.replace(/\/$/, "") ?? null;
  const at = (path: string): string => `${base ?? ""}${path}`;
  const title = page.path === "/" || page.title.includes(brand.name) ? page.title : `${page.title} | ${brand.name}`;
  const business = { "@type": brand.address === null ? "Organization" : "LocalBusiness", "@id": at("/#business"), name: brand.name, description: brand.description, url: at("/"), logo: at("/images/brand/icon-512.png"), ...(brand.address === null ? {} : { address: brand.address }), ...(brand.email === null ? {} : { email: brand.email }), ...(brand.phone === null ? {} : { telephone: brand.phone }) };
  const faqs = page.sections.filter((s) => s.section === "faq").flatMap((s) => (contents[s.id]?.["items"] as { question: string; answer: string }[] | undefined) ?? []);
  return {
    title, description: page.description, url: base === null ? null : at(page.path), image: base === null ? null : at(`/images/og/${page.name}.png`), noindex: page.access !== "guest",
    schema: { "@context": "https://schema.org", "@graph": [
      business,
      { "@type": "WebSite", "@id": at("/#website"), url: at("/"), name: brand.name, publisher: { "@id": business["@id"] } },
      { "@type": "WebPage", "@id": at(`${page.path}#page`), url: at(page.path), name: title, description: page.description, isPartOf: { "@id": at("/#website") }, about: { "@id": business["@id"] }, inLanguage: lang },
      ...(page.path === "/" ? [] : [{ "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: home, item: at("/") }, { "@type": "ListItem", position: 2, name: page.title, item: at(page.path) }] }]),
      ...(faqs.length === 0 ? [] : [{ "@type": "FAQPage", mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) }]),
    ] },
  };
}
export function seoProblems(brand: Brand, pages: PageSpec[], url: string | null): Problem[] {
  const out: Problem[] = [];
  if (url === null) out.push(warning("seo.url", "The address of the site is not set.", "Set it when you know the domain. Link previews, the sitemap and search engines need it.", { run: "vbs set url https://my-site.com" }));
  for (const page of pages.filter((x) => x.access === "guest")) {
    const run = `vbs go page:${page.name}`;
    const long = seoOf(brand, page, {}, url, "Home").title.length;
    if (long > 65) out.push(warning("seo.title", `The title of "${page.name}" has ${long} characters; search engines show about 60.`, "Make it shorter.", { run }));
    if (page.description.length < 50) out.push(warning("seo.description", `The description of "${page.name}" is short.`, "Write one or two sentences, 50 to 160 characters.", { run }));
    const twin = pages.find((x) => x !== page && x.name < page.name && x.title === page.title);
    if (twin !== undefined) out.push(warning("seo.same", `"${page.name}" and "${twin.name}" have the same title.`, "Give each page its own title.", { run }));
  }
  return out;
}
export const sitemap = (pages: PageSpec[], url: string): string => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.filter((p) => p.access === "guest").map((p) => `  <url><loc>${url.replace(/\/$/, "")}${p.path}</loc></url>`).join("\n")}\n</urlset>\n`;
export const robots = (url: string | null, web: boolean): string => `User-agent: *\n${web ? "Disallow: /admin\nDisallow: /api/\n" : "Allow: /\n"}${url === null ? "" : `\nSitemap: ${url.replace(/\/$/, "")}/sitemap.xml\n`}`;
export const llms = (brand: Brand, pages: PageSpec[], url: string | null): string => `# ${brand.name}\n\n> ${brand.description}\n\n## Pages\n\n${pages.filter((p) => p.access === "guest").map((p) => `- [${p.title}](${url?.replace(/\/$/, "") ?? ""}${p.path}): ${p.description}`).join("\n")}\n`;
