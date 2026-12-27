<p align="center"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/logo-dark.svg">
  <img src="docs/media/logo.svg" alt="VB Scoot" width="420">
</picture></p>

<p align="center"><b>Scoot forward or Scoot away.</b><br>
A web framework that small AI models on your own computer can drive.<br>
Built for Cloudflare. Your words stay on your machine.</p>

<p align="center"><b>Never made a website? <a href="docs/start.md">Start here (8-step picture guide, no terminal)</a>.</b></p>

<p align="center"><img src="docs/media/demo.svg" alt="A 4B model on a laptop answers VB Scoot's questions; the finished gym website appears" width="860"></p>

<p align="center"><sub>A real run: a 4B model on a laptop with a 6 GB graphics card, from one paragraph to a finished website in about 3 minutes.</sub></p>

## What comes out

Two made-up businesses. Models of about 15B, running on a home PC, answered the questions. VB Scoot wrote all the code.

<table>
<tr>
<td width="50%"><img src="docs/media/site-pine-wheel.webp" alt="The home page of Pine Wheel, a bicycle workshop: a large serif title on soft green and a short form for a repair request"><br><b>Pine Wheel</b>, a bicycle workshop. Repairs, rentals, courses, and an app for the team.</td>
<td width="50%"><img src="docs/media/site-tide-workshop.webp" alt="The home page of Tide Workshop, a shared workshop: a bold title on pale blue and a form to book a bench"><br><b>Tide Workshop</b>, a shared workshop. 12 lists in the panel: classes, machines, memberships and more.</td>
</tr>
<tr>
<td><img src="docs/media/site-bold.webp" alt="The same Pine Wheel page with very large white words on deep blue and a lime button"><br><b>Pine Wheel again:</b> the same words, other colours, another top.</td>
<td><img src="docs/media/site-elegant.webp" alt="The same Pine Wheel page in dark blue with a classic font and artwork in a tall arch"><br><b>And once more.</b> Each look is a few short commands, such as <code>vbs set look elegant</code>.</td>
</tr>
</table>

The shapes in the arch are drawn by VB Scoot in the colours of the site. They stand in until you add a photo.

## Start

You need [Node.js](https://nodejs.org) 22.18 or newer, and [Git](https://git-scm.com).

```
npm create vb-scoot my-site
```

It gets everything ready by itself, which can take a few minutes the first time. Then:

```
cd my-site
npx vbs next
```

It asks one question at a time. Answer them yourself, or let a model do it:

```
npx vbs ride --model http://localhost:8080
```

That is any model server on this computer that speaks the OpenAI format, such as llama.cpp. See the result with `npx vbs dev`.

**Which model?** We recommend a 9B model, or a mixture-of-experts (MoE) model of about 15B. A 4B model can finish a site too, but the result changes more from run to run, so check every page.

> **Prefer clicking to typing?** Use [VB Harness](https://github.com/V-and-Bruno/vb-harness-for-agentic-building), our free app for local models. We recommend it for VB Scoot.

## How a model works with it

The model never sees your whole project and never writes code. It gets one question, sends one answer, and gets the next question. These are real questions and answers from Pine Wheel, shortened where you see "…".

**Most answers are a number.**

```
STEP 4 of 63: The colours

Choose the colours. If the user named a colour, take the closest.

1. leaf: leaf green with lemon
2. mint: mint with deep teal
3. olive: olive with tomato red
…
Answer with one number.
```
The model answered:

```
1
```

**Some are a few words.** The question says what is needed, how long it may be, and which facts are known.

```
STEP 37 of 63: The words of "features" on "home"

Section "features": what you offer, as three to six cards …
Answer with JSON:
- "title": text, at most 80 characters
- "items": a list of 3 to 6 objects …

Use only facts from above: no invented numbers, …
If this section does not fit after all, answer: drop
```
The model answered:

```
{"title": "What we offer at Pine Wheel", "items": [{"icon": "tool", "title": "Repairs",
 "text": "City, road and cargo bike repairs, from a small service to a full service."}, …]}
```

**A bad answer is refused, and nothing changes.** Here a 4B model invented a number for a gym:

```
STOP fact.unknown
What:  "2-4" is not something the user told us.
Where: stats.items[1].value
Why:   Made-up facts on a real website can hurt the business.
Next:  Leave it out, or ask the user.
```

It sent the answer again without the number, and went on. For Pine Wheel, 60 answers were kept and 10 were refused.

### What it asks

| About | For example | The answer |
|---|---|---|
| **You** | What is the business called, who is it for, which prices may be shown? | your own words |
| **The look** | mood, colours, fonts, the bar at the top, the end of the page | a number |
| **What it keeps** | which lists, what each entry has, who may see it | a short list |
| **The pages** | which pages, which sections on each, how the top looks | a short list, then numbers |
| **The words** | the title, the cards, the questions and answers of one section | a few sentences |

A small website is about 40 questions. An app with many lists is more: Pine Wheel took 60. You can stop at any time and go on later with `vbs next`.

## Why a framework

When a small model builds something bad, the usual advice is to give it more help: a skill, or a better harness. We tried a lot of both. We even [built a harness](https://github.com/V-and-Bruno/vb-harness-for-agentic-building).

They do help. But the model still writes the code, so every run is still a roll of the dice. A big model has good dice. A small one doesn't.

| You add | What it does | What is still up to the model |
|---|---|---|
| **A skill** | tells the model how to do it well | whether it follows the advice, and all of the code |
| **A harness** | checks the work and asks again | all of the code, on every try |
| **A framework** | makes the hard decisions beforehand | a short answer to a small question |

So VB Scoot takes the dice away. The model picks a number or writes a sentence. The framework checks it, then writes the code, and **the same answers always give the same code**. The words can still differ from run to run. The site around them holds.

That is why even a 4B model on a laptop can finish a site. An answer either fits and you move on, or it is refused and nothing changes.

**Scoot forward or Scoot away.**

## How the box works

Small models write broken code, forget what you said, and make things up. So here they never write code.

| A small model… | VB Scoot… |
|---|---|
| forgets | asks one small question at a time, each about 1,600 tokens or less, a long price list a little more |
| writes broken code | takes a number or a few words, and writes the code itself |
| makes up facts | refuses phone numbers, prices, names and quotes you never gave |
| breaks things | changes nothing until an answer passes every check |
| gets stuck | says what is wrong, why, and the one command that fixes it |
| reads your secrets | has no way to: only a person at the keyboard can set one |

Every mistake a 4B model made in our test runs became a rule or a simpler question. In the latest run it answered 44 questions and needed 2 corrections. Read the texts before you publish: it can still write a sentence you would not.

## We make unreliable AI reliable

<p align="center"><a href="https://vandbruno.net/services/ai"><img src="docs/media/reliable.svg" alt="A drawing of the idea. Left: crooked and broken bars, the answers of a model. Middle: one bright line, the check. Right: only straight, equal bars" width="860"></a></p>

<p align="center"><b><a href="https://vandbruno.net/services/ai">Tell us what your AI keeps getting wrong.</a></b></p>

44 questions, 2 corrections, one finished website, from a model that fits on a laptop. The model did not get smarter. The system around it stopped trusting it. Checks don't catch everything, so read the result before you publish it.

That works for more than websites. If your AI is good in the demo and wrong in front of customers, it is the same problem.

VB Scoot is made by V and Bruno, an engineering and design company. We build tools like this for other businesses, from the checks around a model to the screens people use.

## What you get

- **A website that looks designed:** 72 page tops, 84 kinds of sections, 64 colour palettes, 8 font styles, 21 backgrounds, 12 headers with a phone menu, 10 footers, 60 icons. The words stay readable on every palette, and a test checks that.
- **Many designs for the same words:** 259 of them. Cards can stand side by side, pile up while you scroll, or become a row to swipe. Your words never change, so you can swap a design at any time.
- **Small touches:** 63 effects for titles, cards, buttons and pictures. Each is one choice for the whole site, so it never gets too much. People who ask their device for less movement get a still site.
- **Fields of forms:** 13 drop-downs, 8 ways to pick one of a few and 7 checkboxes. Each look brings its own.
- **Ready-made forms:** ten of them, from one field to six. Messages go to your email, to WhatsApp, to Web3Forms, to a form service you already use, or into your own database in a web app.
- **Privacy, terms and cookies:** both pages are drafted from what your site really does, in five designs each. 24 cookie banners, for Europe or for the rest of the world. Nothing counts visitors before they say yes. You are responsible for the words, so you read and confirm both pages before the site goes online.
- **A preview you can click:** press the scooter in the corner to try other colours, give a section another design, see the name of each section, name a click for your visitor reports, or add a picture right where one is missing.
- **A web app, if you need one:** sign-in, records that belong to each other, forms, and up to three levels of access.
- **A panel for your team** at `/admin`: records, people, a page editor with a live preview, redirects and maintenance mode. No code.
- **Search engines:** titles, link previews, a sitemap and structured data, made at every build.
- **Pictures** made small by themselves, and a logo turned into every icon size. No photo yet? Artwork in your colours is drawn in its place, and you are told where a photo belongs.
- **A way back:** every answer is saved. `vbs undo` goes back, and typing it again returns.
- **Its own manual:** `docs/APP.md` explains your site in plain words, and is rewritten at every build.

### The same words, nine designs

<p align="center"><img src="docs/media/nine-designs.webp" alt="One section of Pine Wheel in nine designs: a board, cards, large numbers, a fan of cards, a list beside the title, one large green card, rows with artwork, large lines, and a row to swipe" width="860"></p>

This is one section, "what we offer". There are 84 kinds: prices, opening hours, menus, teams, questions, before and after, places and many more. Change one with `vbs set design:home/features fan`, or press the scooter in the preview.

### Fields that are easy to answer

<p align="center"><img src="docs/media/fields.webp" alt="Three of the eight looks for picking one of a few things: cards with a circle, frames with a tick, and one bar with the chosen part filled" width="860"></p>

Three of the eight ways to pick one of a few. They work with the keyboard too.

### The panel for your team

<p align="center"><img src="docs/media/panel.webp" alt="The panel of Pine Wheel at /admin: a list of three bikes with search, a button to add one and a button to download the list" width="860"></p>

"State" is empty on purpose. Nobody had said which bikes are free, so VB Scoot did not take the model's guess. The team fills it in.

## Sections that fit together

Two good sections can still look wrong next to each other. So every design says what its top and bottom edge look like, and one small table decides what may touch.

<p align="center"><img src="docs/media/fit.svg" alt="The bottom edge of one section meets the top edge of the next. A small table says which edges fit. VB Scoot only chooses what fits, and vbs doctor explains a clash and gives the command that solves it." width="860"></p>

You don't have to think about it: VB Scoot only picks what fits. If you pick something that clashes, it is saved all the same, and `vbs doctor` says why and how to solve it. The whole idea, and how to add a design of your own: [docs/designs.md](docs/designs.md).

## Page files

<img src="docs/media/file.svg" alt="" width="56" align="left"> Pages are `.scoot` files: imports and values between two `---` lines, then HTML with `{values}` in it. VB Scoot writes them for you. Open one if you are curious; you never have to.

**Not locked into the 84 built-in sections:** for a one-off part of your own, you can write a small `.scoot` section by hand. See [Adding your own section (escape hatch)](docs/designs.md#adding-your-own-section-escape-hatch).

<br clear="left">

## Change anything later

```
vbs set                       every setting, what it is now and what it can be
vbs set palette sage          other colours
vbs set hero:home collage     another top for the home page
vbs correct "10 to 4" "9 to 5"  put a wrong fact right, and see where the site still says it
vbs set forms email           where forms are sent
vbs set design                the design of every section, and how to change it
vbs set cards lift            what cards do under the mouse
vbs pictures                  where a photo is missing
vbs image photo.jpg --at home/hero
```

## When something is wrong

```
vbs doctor            what is wrong, and the command that repairs it
vbs fix               does the safe repairs
vbs doctor --prompt   writes a question you can paste into a stronger model
```

## For models

`vbs mcp` offers eight tools to any program that speaks MCP: the next question, an answer, moving back and forth, facts from the user, how things look, help, pictures, and a check. A context of 8,000 tokens is enough.

Help comes in small pieces: `vbs docs hero` explains one thing, `vbs docs --part 1` gives the manual in parts, and `vbs docs --all` gives everything, after a warning about its size.

## Putting it online

1. Make a free account at [cloudflare.com](https://dash.cloudflare.com/sign-up).
2. Let your computer use that account. A page opens; press Allow: `npx wrangler login`
3. Say that this is the real site now: `npx vbs set stage production`
4. See if anything is missing, and do what it says: `npx vbs doctor`
5. Put it online. At the end it shows the address: `npx vbs deploy`
6. Tell the site its address, then do step 5 again: `npx vbs set url https://my-site.pages.dev`

After a change, run `npx vbs deploy` again. The same steps are in `vbs docs publish`, in the preview menu and in your site's `docs/APP.md`.

Pages without sign-in go to Cloudflare Pages, and web apps to Cloudflare Workers with a D1 database. The free plan is enough to start. The paid plan is a recommendation for busy apps: checking a password takes about 90 ms of computing.

## What it is not for

It is not made for bookings, shops or payments. It is at its best with company sites, small customer lists and internal tools.

Not there yet:

- one component library (shadcn/ui) and one database (Cloudflare D1)
- your own kinds of sections as built-in, guide-managed choices, beyond the 84 (a hand-written [escape hatch](docs/designs.md#adding-your-own-section-escape-hatch) is there)
- a real deploy has not been tested from every system; the output does run in Cloudflare's local runtime

## Batteries included, and thank you

VB Scoot is small because it stands on good open source work. All of this is set up for you, so there is nothing to choose or connect:

| What for | Battery | Licence |
|---|---|---|
| Pages | [React](https://github.com/react/react) | MIT |
| Buttons, menus, dialogs | [shadcn/ui](https://github.com/shadcn-ui/ui), on [Radix Primitives](https://github.com/radix-ui/primitives) | MIT |
| Styling | [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss), [tw-animate-css](https://github.com/Wombosvideo/tw-animate-css), [cva](https://github.com/joe-bell/cva), [cn](https://github.com/shadcn-ui/cn) | MIT, cva Apache-2.0 |
| Icons | [Lucide](https://github.com/lucide-icons/lucide) | ISC |
| Fonts | [Fontsource](https://github.com/fontsource/font-files): Inter, Manrope, Outfit, DM Sans, Space Grotesk, Fraunces, Playfair Display, Bricolage Grotesque; [Google Fonts by Expo](https://github.com/expo/google-fonts) for link previews | OFL-1.1 |
| Small messages, light and dark | [Sonner](https://github.com/emilkowalski/sonner), [next-themes](https://github.com/pacocoursey/next-themes) | MIT |
| Addresses and controllers | [Hono](https://github.com/honojs/hono) and its [Node.js server](https://github.com/honojs/node-server) | MIT |
| Database | [Drizzle ORM](https://github.com/drizzle-team/drizzle-orm), on Cloudflare D1 | Apache-2.0 |
| Sign-in | [Better Auth](https://github.com/better-auth/better-auth), or JWT through Hono | MIT |
| Password safety | [noble-hashes](https://github.com/paulmillr/noble-hashes) for argon2id; the usual scrypt is part of Cloudflare and Node.js | MIT |
| Pictures | [sharp](https://github.com/lovell/sharp), [resvg-js](https://github.com/thx/resvg-js) | Apache-2.0, MPL-2.0 |
| Building | [esbuild](https://github.com/evanw/esbuild) | MIT |
| Going online | [Wrangler](https://github.com/cloudflare/workers-sdk) by Cloudflare, fetched when you need it | MIT or Apache-2.0 |

**Thank you** to everyone who writes, repairs and answers questions about these projects. If VB Scoot is useful to you, give them a star or [sponsor](https://github.com/sponsors) one of them. The way routes and controllers are written was inspired by [AdonisJS](https://github.com/adonisjs/core); thank you too.

None of these projects is connected with VB Scoot or responsible for it.

## Made in the UAE

VB Scoot is made by [V and Bruno](https://vandbruno.net/) in Sharjah. As far as we could find in December 2026, it is the first web framework for Cloudflare made for small local models. If you know an earlier one, tell us and we will change this line.

[Apache-2.0](LICENSE). Parts by others are listed in [NOTICE](NOTICE).
