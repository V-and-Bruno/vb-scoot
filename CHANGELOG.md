# Changes

Versions follow [semver](https://semver.org): before 1.0.0 the middle number goes up when something new arrives or changes how you work, and the last one for repairs. See yours with `vbs --version`.

## 0.5.0

- Put it online: a step-by-step flow in the scooter menu and `vbs deploy`, for websites on Cloudflare Pages and web apps on Cloudflare Workers with D1. It stops safely, goes on from where it stopped, and can make the first admin of the panel.
- Tables in the panel: a page to see and change records, and to add fields. Values keep their kinds, lists and dates stay right, and a list can be downloaded as CSV.
- `vbs pull` brings changes made in the panel into the files of the project. A deploy stops before building or sending anything when the live site's tables were changed in the panel and the project does not have those changes yet.

## 0.4.0

- A redrawn scooter in the logo, and SCOOT under it in the icon.
- Pages that are not open to someone, and pages that break, now say so in plain words with a way back. They used to show raw data.
- Sections have designs: the same words in another arrangement. VB Scoot chooses one that fits, and `vbs set design` shows the others.
- Neighbours are checked: designs that clash are never chosen by themselves, and `vbs doctor` explains a clash and gives the command that solves it. How it works: `docs/designs.md`, or `vbs docs fit`.
- Small touches for the whole site: what titles, cards, buttons and pictures do. One choice each, see `vbs set effects`.
- The scooter menu can change the section you are looking at, and the small touches. The page stays where it is, and Undo takes a try back.
- The preview shows a change sooner, and never misses one when you click fast.
- The page editor in the panel has the design of a section, and marks the ones that clash with a neighbour.
- Models have a tool for it too: `scoot_set` lists and changes how things look, and nothing else.

## 0.3.0

- A starter for npm: `npm create vb-scoot my-site`. It downloads VB Scoot once in place of twice.

## 0.2.0

- Page files now end in `.scoot`. `.vbh` sounded like VB Harness, which is another program. A project made before this needs its `.vbh` files, and the imports that name them, renamed.
- `.scoot` files have an icon of their own, and editors that read `.vscode` colour them like HTML.

## 0.1.1

- Installing from GitHub is much faster: npm no longer downloads the tools that only we need.
- `new` also installs the project, so there is one step less.
- Commands shown in your terminal start with `npx`, so they work when you copy them.
- The README lists everything VB Scoot is built with, with links, licences and our thanks.

## 0.1.0

- The first version: the guide, websites and web apps, the panel, the preview menu, and help for small local models.
