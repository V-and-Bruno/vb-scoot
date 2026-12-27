// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { LookName } from "./index.ts";

// Cookies and consent. Nothing that counts visits or shows ads is loaded before a visitor says yes, in every mode.
// Saying no is as easy as saying yes: the same kind of button, side by side. Nothing is ticked beforehand.

export const CONSENTS = {
  none: "no banner: the site counts nothing and shows no ads, so nobody has to be asked",
  eu: "for visitors from the EU, the UK and Switzerland: accept all, reject all, or choose",
  choices: "like eu, with every choice open on the banner from the start",
  global: "for the rest of the world: accept or reject",
} as const;
export type Consent = keyof typeof CONSENTS;
/** What a visitor can agree to. What the site needs to work is never asked. */
export const USES = { stats: "counting visits", ads: "ads and what they lead to", extras: "videos, maps and other things from other sites" } as const;
export type Use = keyof typeof USES;

export interface Banner { says: string; place: "right" | "left" | "center" | "wide" | "middle" | "top" | "topright"; shape: string; icon: string | null; draw: "line" | "solid" | "badge" }
const b = (place: Banner["place"], shape: string, icon: string | null, draw: Banner["draw"], says: string): Banner => ({ says, place, shape, icon, draw });
/** All of them float above everything else on the page. Each works in every mode. */
export const BANNERS = {
  corner: b("right", "card", null, "line", "a calm card at the bottom right"),
  crumb: b("right", "card", "cookie", "line", "a card at the bottom right with a cookie"),
  jar: b("right", "card", "cookie", "badge", "a card at the bottom right, the cookie in a circle"),
  slip: b("right", "slim", null, "line", "a small slip at the bottom right"),
  guard: b("right", "dark", "shield", "line", "a dark card at the bottom right with a shield"),
  ticket: b("right", "ticket", "cookie", "solid", "a ticket with a dashed edge at the bottom right"),
  pocket: b("left", "card", null, "line", "a calm card at the bottom left"),
  anchor: b("left", "dark", "lock", "badge", "a dark card at the bottom left with a lock"),
  leaflet: b("left", "outline", "eye", "line", "a fine outline at the bottom left with an eye"),
  memo: b("left", "tint", "cookie", "solid", "a note in the second colour at the bottom left"),
  tag: b("left", "slim", "cookie", "line", "a small slip at the bottom left with a cookie"),
  dock: b("center", "bar", null, "line", "one floating bar at the bottom, in the middle"),
  raft: b("center", "bar", "cookie", "badge", "a floating bar with a cookie in a circle"),
  pebble: b("center", "pill", null, "line", "a round bar at the bottom, in the middle"),
  capsule: b("center", "pill", "cookie", "solid", "a round bar with a cookie"),
  shelf: b("center", "split", "sliders", "line", "a bar in two parts, the buttons on a coloured ground"),
  ribbon: b("wide", "main", null, "line", "a wide bar in the main colour"),
  ledge: b("wide", "edge", "shield", "line", "a wide bar with a coloured line on top and a shield"),
  plank: b("wide", "dark", "cookie", "line", "a wide dark bar with a cookie"),
  beam: b("top", "bar", null, "line", "a floating bar at the top"),
  porch: b("top", "edge", "lock", "line", "a bar at the top with a coloured line and a lock"),
  kite: b("topright", "card", "sliders", "badge", "a card at the top right with sliders in a circle"),
  stage: b("middle", "card", "cookie", "badge", "a card in the middle of the window; the page can still be used"),
  poster: b("middle", "dark", null, "line", "a large dark card in the middle; the page can still be used"),
} as const satisfies Record<string, Banner>;
export type BannerName = keyof typeof BANNERS;
export const BANNER_FOR: Record<LookName, BannerName> = { clean: "corner", warm: "jar", bold: "ribbon", tech: "guard", elegant: "leaflet", round: "capsule", studio: "ticket", paper: "ledge" };
export const bannerOf = (c: { banner?: string | null; look: string }): BannerName => (c.banner && Object.hasOwn(BANNERS, c.banner) ? (c.banner as BannerName) : BANNER_FOR[c.look as LookName] ?? "corner");

/** Five designs for each page. The first one is used when nobody chooses. */
export const PRIVACY_DESIGNS = {
  contents: "a list of the parts on the left that stays, the words on the right",
  answers: "every part is a question that opens",
  cards: "every part on a card, two in a row",
  plain: "one calm column, like a letter",
  glance: "the short version in large words first, then all of it",
} as const;
export const TERMS_DESIGNS = {
  numbers: "numbered parts, so people can point at one",
  sheet: "a sheet of paper on a soft ground",
  columns: "the title of each part on the left, its words on the right",
  folds: "parts that open, the first one is open",
  ledger: "fine lines between the parts, in two columns",
} as const;
export const LEGAL = { privacy: PRIVACY_DESIGNS, terms: TERMS_DESIGNS } as const;
/** "auto" takes the design that goes with the look. */
const LEGAL_FOR: Record<LookName, { privacy: keyof typeof PRIVACY_DESIGNS; terms: keyof typeof TERMS_DESIGNS }> = {
  clean: { privacy: "contents", terms: "numbers" }, warm: { privacy: "cards", terms: "folds" }, bold: { privacy: "glance", terms: "columns" }, tech: { privacy: "contents", terms: "columns" },
  elegant: { privacy: "plain", terms: "ledger" }, round: { privacy: "answers", terms: "folds" }, studio: { privacy: "glance", terms: "sheet" }, paper: { privacy: "plain", terms: "sheet" },
};
export const legalDesign = (name: LegalName, design: string, look: string): string => (Object.hasOwn(LEGAL[name], design) ? design : (LEGAL_FOR[look as LookName] ?? LEGAL_FOR.clean)[name]);
export type LegalName = keyof typeof LEGAL;
export const LEGAL_NAMES = Object.keys(LEGAL) as LegalName[];

export interface ConsentWords { title: string; text: string; accept: string; acceptAll: string; reject: string; rejectAll: string; choose: string; save: string; settings: string; privacy: string; always: string; needed: string; neededText: string; uses: Record<Use, [name: string, text: string]>; saved: string; follows: string }
export const CONSENT_WORDS: Record<string, ConsentWords> = {
  en: { title: "Your choice about cookies", text: "This site works without them. With your OK we also use cookies for: {uses}.", accept: "Accept", acceptAll: "Accept all", reject: "Reject", rejectAll: "Reject all", choose: "Choose", save: "Save my choice", settings: "Cookie settings", privacy: "Privacy", always: "Always on", needed: "Needed", neededText: "Without these the site does not work.", uses: { stats: ["Statistics", "Shows us how many people visit and what they look at."], ads: ["Marketing", "Measures ads and fits them to you."], extras: ["Extras", "Videos, maps and other things from other sites."] }, saved: "Your choice is saved.", follows: "Your browser asks sites not to track you. This site follows that." },
  de: { title: "Ihre Wahl zu Cookies", text: "Diese Seite funktioniert auch ohne. Mit Ihrer Zustimmung nutzen wir zusätzlich Cookies für: {uses}.", accept: "Akzeptieren", acceptAll: "Alle akzeptieren", reject: "Ablehnen", rejectAll: "Alle ablehnen", choose: "Auswählen", save: "Auswahl speichern", settings: "Cookie-Einstellungen", privacy: "Datenschutz", always: "Immer aktiv", needed: "Notwendig", neededText: "Ohne diese funktioniert die Seite nicht.", uses: { stats: ["Statistik", "Zeigt uns, wie viele Menschen die Seite besuchen und was sie ansehen."], ads: ["Marketing", "Misst Werbung und passt sie an Sie an."], extras: ["Extras", "Videos, Karten und andere Inhalte von anderen Seiten."] }, saved: "Ihre Auswahl ist gespeichert.", follows: "Ihr Browser bittet darum, Sie nicht zu verfolgen. Diese Seite hält sich daran." },
  fr: { title: "Votre choix sur les cookies", text: "Ce site fonctionne sans eux. Avec votre accord, nous utilisons aussi des cookies pour : {uses}.", accept: "Accepter", acceptAll: "Tout accepter", reject: "Refuser", rejectAll: "Tout refuser", choose: "Choisir", save: "Enregistrer mon choix", settings: "Paramètres des cookies", privacy: "Confidentialité", always: "Toujours actifs", needed: "Nécessaires", neededText: "Sans eux, le site ne fonctionne pas.", uses: { stats: ["Statistiques", "Nous montrent combien de personnes visitent le site et ce qu'elles regardent."], ads: ["Marketing", "Mesure les publicités et les adapte à vous."], extras: ["Extras", "Vidéos, cartes et autres contenus d'autres sites."] }, saved: "Votre choix est enregistré.", follows: "Votre navigateur demande de ne pas vous suivre. Ce site le respecte." },
  es: { title: "Su decisión sobre las cookies", text: "Este sitio funciona sin ellas. Con su permiso, también usamos cookies para: {uses}.", accept: "Aceptar", acceptAll: "Aceptar todo", reject: "Rechazar", rejectAll: "Rechazar todo", choose: "Elegir", save: "Guardar mi elección", settings: "Ajustes de cookies", privacy: "Privacidad", always: "Siempre activas", needed: "Necesarias", neededText: "Sin ellas el sitio no funciona.", uses: { stats: ["Estadísticas", "Nos muestran cuántas personas visitan el sitio y qué miran."], ads: ["Marketing", "Mide los anuncios y los adapta a usted."], extras: ["Extras", "Vídeos, mapas y otros contenidos de otros sitios."] }, saved: "Su elección está guardada.", follows: "Su navegador pide que no se le rastree. Este sitio lo respeta." },
  it: { title: "La sua scelta sui cookie", text: "Questo sito funziona anche senza. Con il suo consenso usiamo i cookie anche per: {uses}.", accept: "Accetta", acceptAll: "Accetta tutto", reject: "Rifiuta", rejectAll: "Rifiuta tutto", choose: "Scegli", save: "Salva la mia scelta", settings: "Impostazioni dei cookie", privacy: "Privacy", always: "Sempre attivi", needed: "Necessari", neededText: "Senza questi il sito non funziona.", uses: { stats: ["Statistiche", "Ci mostrano quante persone visitano il sito e che cosa guardano."], ads: ["Marketing", "Misura gli annunci e li adatta a lei."], extras: ["Extra", "Video, mappe e altri contenuti da altri siti."] }, saved: "La sua scelta è salvata.", follows: "Il suo browser chiede di non essere tracciato. Questo sito lo rispetta." },
  nl: { title: "Uw keuze over cookies", text: "Deze site werkt ook zonder. Met uw toestemming gebruiken we ook cookies voor: {uses}.", accept: "Accepteren", acceptAll: "Alles accepteren", reject: "Weigeren", rejectAll: "Alles weigeren", choose: "Kiezen", save: "Mijn keuze opslaan", settings: "Cookie-instellingen", privacy: "Privacy", always: "Altijd aan", needed: "Noodzakelijk", neededText: "Zonder deze werkt de site niet.", uses: { stats: ["Statistieken", "Laat ons zien hoeveel mensen de site bezoeken en wat ze bekijken."], ads: ["Marketing", "Meet advertenties en stemt ze op u af."], extras: ["Extra's", "Video's, kaarten en andere inhoud van andere sites."] }, saved: "Uw keuze is opgeslagen.", follows: "Uw browser vraagt om u niet te volgen. Deze site houdt zich daaraan." },
  pt: { title: "A sua escolha sobre cookies", text: "Este site funciona sem eles. Com a sua autorização, também usamos cookies para: {uses}.", accept: "Aceitar", acceptAll: "Aceitar tudo", reject: "Rejeitar", rejectAll: "Rejeitar tudo", choose: "Escolher", save: "Guardar a minha escolha", settings: "Definições de cookies", privacy: "Privacidade", always: "Sempre ativos", needed: "Necessários", neededText: "Sem estes o site não funciona.", uses: { stats: ["Estatísticas", "Mostram-nos quantas pessoas visitam o site e o que veem."], ads: ["Marketing", "Mede os anúncios e adapta-os a si."], extras: ["Extras", "Vídeos, mapas e outros conteúdos de outros sites."] }, saved: "A sua escolha está guardada.", follows: "O seu navegador pede para não ser seguido. Este site respeita isso." },
  pl: { title: "Twój wybór dotyczący plików cookie", text: "Ta strona działa także bez nich. Za Twoją zgodą używamy plików cookie również do: {uses}.", accept: "Akceptuję", acceptAll: "Akceptuję wszystkie", reject: "Odrzucam", rejectAll: "Odrzucam wszystkie", choose: "Wybieram", save: "Zapisz mój wybór", settings: "Ustawienia cookie", privacy: "Prywatność", always: "Zawsze włączone", needed: "Niezbędne", neededText: "Bez nich strona nie działa.", uses: { stats: ["Statystyka", "Pokazuje nam, ile osób odwiedza stronę i co ogląda."], ads: ["Marketing", "Mierzy reklamy i dopasowuje je do Ciebie."], extras: ["Dodatki", "Filmy, mapy i inne treści z innych stron."] }, saved: "Twój wybór został zapisany.", follows: "Twoja przeglądarka prosi, aby Cię nie śledzić. Ta strona to respektuje." },
};
export const consentWords = (lang: string): ConsentWords => CONSENT_WORDS[lang.slice(0, 2)] ?? CONSENT_WORDS["en"]!;

export interface CookieRow { name: string; who: string; why: string; time: string; use: Use | "needed" }
/** Every cookie the framework knows of. One that you add yourself belongs in src/data/legal/cookies.json. */
export function cookiesOf(c: { mode: string; consent: string; uses: readonly string[]; gtm: string | null; auth: string }): CookieRow[] {
  return [
    ...(c.consent === "none" ? [] : [{ name: "site_consent", who: "this site", why: "remembers your choice about cookies", time: "6 months", use: "needed" as const }]),
    ...(c.mode === "web" ? [{ name: c.auth === "jwt" ? "vbs_token" : "better-auth.session_token", who: "this site", why: "keeps the team of this site signed in; visitors do not get it", time: "up to 7 days", use: "needed" as const }] : []),
    ...(c.gtm !== null && c.uses.includes("stats") ? [{ name: "_ga, _ga_*", who: "Google", why: "tells visitors apart, to count visits", time: "up to 2 years", use: "stats" as const }] : []),
    ...(c.gtm !== null && c.uses.includes("ads") ? [{ name: "_gcl_au", who: "Google", why: "measures what ads lead to", time: "3 months", use: "ads" as const }] : []),
  ];
}
