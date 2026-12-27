<p align="center"><a href="https://github.com/V-and-Bruno/vb-scoot"><img src="https://raw.githubusercontent.com/V-and-Bruno/vb-scoot/main/docs/media/logo.svg" alt="VB Scoot" width="360"></a></p>

<p align="center"><b>Start a website that a small AI model on your own computer can finish.</b></p>

```
npm create vb-scoot my-site
```

This makes the folder `my-site`, gets [VB Scoot](https://www.npmjs.com/package/vb-scoot) and tells you what to type next. The first time takes a few minutes. You need [Node.js](https://nodejs.org) 22.18 or newer, and [Git](https://git-scm.com).

<p align="center"><img src="https://raw.githubusercontent.com/V-and-Bruno/vb-scoot/main/docs/media/demo.svg" alt="A small model on a laptop answers VB Scoot's questions; the finished gym website appears" width="760"></p>

<table><tr>
<td width="50%"><img src="https://raw.githubusercontent.com/V-and-Bruno/vb-scoot/main/docs/media/site-pine-wheel.webp" alt="A bicycle workshop site in soft green"></td>
<td width="50%"><img src="https://raw.githubusercontent.com/V-and-Bruno/vb-scoot/main/docs/media/site-elegant.webp" alt="The same site in dark blue with artwork in a tall arch"></td>
</tr></table>

Two looks of the same site. A model on a home PC answered the questions. [See more, with the questions it was asked](https://github.com/V-and-Bruno/vb-scoot#what-comes-out).

## Then

```
cd my-site
npx vbs next
```

VB Scoot asks one small question at a time. Answer them yourself, or let a model on your computer do it:

```
npx vbs ride --model http://localhost:8080
```

Look at your site with `npx vbs dev`. Lost? `npx vbs docs` lists every topic.

## What you get

- **A designed website.** You answer questions; VB Scoot writes the code and checks it. The same answers always give the same code.
- **Or a web app:** sign-in, lists, forms and a panel for your team.
- **Made for Cloudflare.** Going online is one guided step at a time.
- **No made-up facts slipping in unnoticed:** prices, phone numbers and names must come from you. Still read every page before you publish.

## Choose the kind of site right away

You can leave this out: it is one of the first questions.

| You want | Type |
|---|---|
| Pages only | `npm create vb-scoot my-site -- --mode static` |
| A web app with sign-in | `npm create vb-scoot my-site -- --mode web` |

## More

- [Never made a website? Start here, with pictures](https://github.com/V-and-Bruno/vb-scoot/blob/main/docs/start.md)
- [Everything about VB Scoot](https://github.com/V-and-Bruno/vb-scoot#readme)
- [What changed in each version](https://github.com/V-and-Bruno/vb-scoot/blob/main/CHANGELOG.md)
- [Something is wrong? Tell us](https://github.com/V-and-Bruno/vb-scoot/issues)

Free and open source, Apache-2.0. Made by [V and Bruno](https://vandbruno.net/).
