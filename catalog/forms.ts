// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

// Ready-made forms, from one field to six. The model picks one by its name; nobody has to think of fields.

export interface FormField { name: string; label: string; type: "string" | "email" | "phone" | "date" | "number" | "text" | "choice"; required?: true; options?: readonly string[]; half?: true; hint?: string }
export interface FormKind { says: string; button: string; fields: readonly FormField[] }
const name = { name: "name", label: "Your name", type: "string", required: true, half: true } as const;
const email = { name: "email", label: "Email", type: "email", required: true, half: true } as const;
const phone = { name: "phone", label: "Phone", type: "phone", required: true, half: true } as const;
const message = { name: "message", label: "Your message", type: "text", required: true } as const;

export const FORMS = {
  newsletter: { says: "1 field: email, to get news", button: "Keep me posted", fields: [{ ...email, half: undefined }] },
  callback: { says: "2 fields: name and phone, to be called back", button: "Call me back", fields: [name, phone] },
  contact: { says: "3 fields: name, email and message; fits every site", button: "Send message", fields: [name, email, message] },
  feedback: { says: "3 fields: how was it, what was good, name", button: "Send feedback", fields: [{ name: "rating", label: "How was it?", type: "choice", options: ["Very good", "Good", "Fair", "Not good"], required: true, half: true }, { ...name, required: undefined }, { name: "message", label: "What should we know?", type: "text", required: true }] },
  enquiry: { says: "4 fields: name, phone, email and message", button: "Send enquiry", fields: [name, phone, { ...email, required: undefined, half: undefined }, message] },
  visit: { says: "5 fields: name, phone, a good day, time of day and a note, to come by", button: "Ask for a visit", fields: [name, phone, { name: "day", label: "A day that suits you", type: "date", required: true, half: true }, { name: "time", label: "Time of day", type: "choice", options: ["Morning", "Afternoon", "Evening"], half: true }, { ...message, label: "Anything we should know?", required: undefined }] },
  event: { says: "5 fields: name, email, how many people, phone and a note", button: "Count me in", fields: [name, email, { name: "people", label: "How many people?", type: "number", required: true, half: true }, { ...phone, required: undefined }, { ...message, label: "Note", required: undefined }] },
  quote: { says: "5 fields: name, phone, email, what is needed and when, for a price", button: "Get a price", fields: [name, phone, email, { name: "when", label: "When do you need it?", type: "choice", options: ["As soon as possible", "This month", "Later", "Just looking"], half: true }, { ...message, label: "What do you need?" }] },
  support: { says: "5 fields: name, email, topic, how urgent and what happened", button: "Ask for help", fields: [name, email, { name: "topic", label: "What is it about?", type: "string", required: true, half: true }, { name: "urgent", label: "How urgent is it?", type: "choice", options: ["It can wait", "This week", "Today"], half: true }, { ...message, label: "What happened?" }] },
  job: { says: "6 fields: name, email, phone, the job, a link and a few words, to apply", button: "Apply", fields: [name, email, phone, { name: "job", label: "Which job?", type: "string", required: true, half: true }, { name: "link", label: "Link to your CV or profile", type: "string", hint: "for example LinkedIn" }, { ...message, label: "A few words about you" }] },
} as const satisfies Record<string, FormKind>;
export type FormName = keyof typeof FORMS;
export const formOf = (kind: string): FormKind => FORMS[kind as FormName] ?? FORMS.contact;

/** Where a ready-made form is sent. */
export const SENDS = {
  database: "into the site's own list, to read in the panel",
  email: "opens the visitor's own email program with the message written out; needs only your email address, costs nothing",
  whatsapp: "opens WhatsApp with the message written out; needs a phone number, costs nothing",
  web3forms: "arrives by email through web3forms.com; needs a free key",
  other: "another form service, such as Formspree, Getform or Basin; needs its address",
} as const;
export type Send = keyof typeof SENDS;

export interface FormsTo { to: Send; value: string | null }
export interface Sending { to: Send; action: string; number: string | null; hidden: Record<string, string>; /** the other site the form talks to */ host: string | null; ready: boolean }
/** Where the forms of this site go. Without a choice: the database when there is one, else WhatsApp on the phone of the business, else its email. */
export function sendingOf(config: { mode: string; forms: FormsTo | null }, brand: { name: string; phone: string | null; email?: string | null }, title = "Message"): Sending {
  const { to, value } = config.forms ?? { to: config.mode === "web" ? "database" : brand.phone === null && brand.email ? "email" : "whatsapp", value: null } as FormsTo;
  const none = { to, action: "#", number: null, hidden: {}, host: null, ready: false };
  if (to === "database") return { ...none, action: "/api/form", ready: config.mode === "web" };
  if (to === "email") { const mail = value ?? brand.email ?? null; return mail === null ? none : { ...none, action: `mailto:${mail}`, ready: true }; }
  if (to === "whatsapp") {
    const number = (value ?? brand.phone ?? "").replace(/^\+|\D/g, "").replace(/^00/, "");
    return number.length < 8 ? none : { ...none, number, action: `https://wa.me/${number}`, ready: true };
  }
  if (to === "web3forms") return { ...none, action: "https://api.web3forms.com/submit", host: "https://api.web3forms.com", hidden: { access_key: value ?? "", subject: `${title} from ${brand.name}`, from_name: brand.name }, ready: value !== null };
  return value === null ? none : { ...none, action: value, host: new URL(value).origin, hidden: { subject: `${title} from ${brand.name}` }, ready: true };
}
/** What the security rules of a page must allow, so that its forms can be sent. Without scripts the browser itself opens the email program. */
export const mayGoTo = (send: Sending): { form: string; connect: string } => ({ form: send.to === "email" ? " mailto:" : send.host === null ? "" : ` ${send.host}`, connect: send.host === null ? "" : ` ${send.host}` });
