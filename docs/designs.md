# Sections, designs, and what fits together

A section is a part of a page, such as `features` or `partners`. A design is the way it is arranged and how it moves.

<p align="center"><img src="media/designs.svg" alt="The words of one section on the left; on the right the same words as cards, as a stack and as a rail" width="860"></p>

**One content, many designs.** A design never changes your words, so you can swap it whenever you like and swap it back.

## Choose a design

You need not. Every new section gets a design that suits its words and its neighbours, and the same answers always get the same one.

To try others, run `vbs dev`, press the scooter at the bottom right, then **Change this section**. The arrows go through the designs that fit. What you see is saved, and **Undo** takes it back.

The same with commands:

```
vbs set design                       every section, and the design it has now
vbs set design:home/features         the designs of one section
vbs set design:home/features stack   take another one
vbs undo                             take it back
```

`home/features` is a place: the page, a slash, the section.

In a web app, the panel at `/admin` has the same choice in its page editor, under **Design**.

## Why some do not fit

Two sections can each look good and still look wrong together. Two coloured bands that touch look like one big block. A picture right under another picture leaves no place to rest.

<p align="center"><img src="media/fit.svg" alt="The bottom edge of one section meets the top edge of the next; a small table says which edges fit; VB Scoot only chooses what fits, and vbs doctor explains a clash" width="860"></p>

Nobody rates pairs of designs. That would be thousands of opinions. Instead, every design says three things about itself, and two small rules do the rest.

**1. Its edges.** What its top and its bottom look like:

- `open`: calm space, on the ground of the page
- `band`: a coloured band from side to side
- `picture`: a picture from side to side
- `pile`: cards that stay in place while the page moves on
- `over`: a part that hangs over the edge

**2. How it moves:** `still`, `glide` (past, without an end), `swipe` (a row to step through), `scroll` (with the page) or `play` (by itself, or when you point at it).

### Rule one: edges that touch must fit

<!-- the table: node scripts/fit.ts -->

| The upper section ends with ↓, the lower one starts with → | `open` | `band` | `picture` | `pile` | `over` |
| --- | :---: | :---: | :---: | :---: | :---: |
| **`open`** | ✓ | ✓ | ✓ | ✓ | ✓ |
| **`band`** | ✓ | ✗ | ✓ | ✓ | ✓ |
| **`picture`** | ✓ | ✓ | ✗ | ✓ | ✗ |
| **`pile`** | ✓ | ✓ | ✗ | ✗ | ✗ |
| **`over`** | ✓ | ✗ | ✗ | ✗ | ✗ |

Why each ✗ does not go together:

- `band`, then `band`: two coloured bands touch and look like one
- `picture`, then `picture`: two pictures touch, with nothing to rest on between them
- `picture`, then `over`: the hanging part covers the picture
- `pile`, then `picture`: the picture slides over the cards that are still in place
- `pile`, then `pile`: one pile runs into the next
- `pile`, then `over`: the hanging part slides under the cards that stay in place
- `over`, then `band`: the hanging part cuts into the coloured band
- `over`, then `picture`: the hanging part covers the picture
- `over`, then `pile`: the hanging part covers the first card
- `over`, then `over`: two hanging parts meet

<!-- end of the table -->

`open` fits with everything. Every section has at least one design that is open on both sides and still, so there is always a way out.

### Rule two: not the same movement twice

Two neighbours never move in the same way, because it looks like a mistake. And at most two sections on a page move with the scrolling, or the page feels stuck.

## What VB Scoot does with it

- **It chooses:** only designs that fit the neighbours, suit the number of items, and do not wait for pictures you do not have. A design that is not on the page yet comes first.
- **You choose:** anything you like. It is saved, and you are told when something clashes.
- **`vbs doctor`** finds every clash, also after you moved sections around. It says why, and gives the command that solves it:

```
CAREFUL design.clash
What:  "partners" and "partners-2" on the page "home" do not go together: two coloured bands touch and look like one.
Where: src/data/home/page.json
Next:  Give "partners-2" a design that goes with "partners".
Run:   vbs set design:home/partners-2 row
```

A clash is advice. It never stops a build.

## Add a design

For people who work on VB Scoot itself. As an example: `lines`, a quiet list for `features`.

1. **Write the file** `template/designs/features/lines.scoot`. It gets the same words as every other design of the section:

   ```
   ---
   import Band from "@/views/components/base/Band.scoot";
   const { id, title, text, items, top, turn } = props;
   ---
   <Band id={id} title={title} text={text} top={top} turn={turn}>
     <ul class="divide-y">{items.map((item) => <li key={item.title} class="py-6"><h3 class="text-h3">{item.title}</h3><p class="mt-2 text-muted-foreground">{item.text}</p></li>)}</ul>
   </Band>
   ```

2. **Add one line** to the catalog, in `catalog/designs/lists.ts`:

   ```ts
   lines: { says: "a quiet list with fine lines between" },
   ```

   The name is one simple word of 3 to 12 small letters. `says` is 10 to 90 characters that a beginner understands.

3. **Say honestly what it is.** This one is open on both sides and still, which is what you get when you write nothing. Otherwise add what is true:

   | Write | When |
   |---|---|
   | `top`, `bottom` | an edge is not `open` |
   | `move` | it is not `still` |
   | `min`, `max` | it only looks good with so many items |
   | `photo: true` | it is made for real pictures |

   That is all. The rules above now cover the new design next to every other one.

4. **Look at it:** `node test/look.ts <folder> features/lines` builds a page with it between two calm sections. Look at 390 and 1280 pixels, in a light and a dark palette.

5. **Test it:** `node --test test/designs.test.ts` checks the file, the line and the build.

If you change the rules in `catalog/designs/fit.ts`, run `node scripts/fit.ts`. It draws the picture and the table on this page again. A test fails when you forget.

## Adding your own section (escape hatch)

The 42 built-in sections are not a lock. If you need one small part that is only yours, write it as a `.scoot` file. You need a little HTML and JavaScript; the questions, the panel and the design menu will not manage it.

1. **Write your section** in `src/views/sections/note.scoot`:

   ```
   ---
   const { title, text } = props;
   ---
   <section id="note" data-section="note" class="wrap py-16">
     <h2 class="text-h2">{title}</h2><p class="mt-2 text-muted-foreground">{text}</p>
   </section>
   ```

   It gets the same words as every other section: `props` carries `id`, `title`, `text`, `top` and `turn`.

2. **Keep your own copy of the page** that will show it: `vbs own src/views/pages/home.scoot`. From then on VB Scoot leaves that page file alone.

3. **Import it and add it** to `src/views/pages/home.scoot`, inside the layout beside the built-in sections:

   ```
   import Note from "@/views/sections/note.scoot";
   ...
   <Note title="Good to know" text="We are closed on Fridays." />
   ```

4. **Look at it:** `vbs dev`, or make the site with `vbs build`.

To change its words or look, edit the `.scoot` file. To go back to a page VB Scoot writes again, run `vbs reset src/views/pages/home.scoot`.
