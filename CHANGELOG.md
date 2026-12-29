# Changes

Versions follow [semver](https://semver.org): before 1.0.0 the middle number goes up when something new arrives or changes how you work, and the last one for repairs. See yours with `vbs --version`.

## 0.6.4

- Fixed: a yes/no field sent as "yes" or "1" was saved as no, and a yes or an empty list could be saved as a number.
- Fixed: a damaged cookie choice counted as an answer. The visitor is now asked again.
- Fixed: comments in the secrets file were read as secrets, and a name with a space before the "=" was added twice instead of replaced.
- Fixed: the year 0000 in an imported list became 2000. Such a date is now refused.
- Fixed: a drawing written as `<svg/>` made the accessibility check read the rest of the page wrongly.
- Fixed: an address with a missing part now stops with a clear error instead of containing the word "undefined".
- Fixed: a model's answer with a note in brackets after it is read correctly.
- Fixed: a person's name is recognised in your notes in capital or small letters, and with accents.

## 0.6.3

- Fixed: a list made in the panel could show visitors or employees the names of records from a list they may not read. Lists written at build time were not affected.
- Each page card in the panel has a three-dot menu to change the page's name, title or address. The old address forwards to the new one.
- The panel has a new guidebook under "How it works", with drawings, a copy-as-prompt button and a printable handbook. It opens after the first sign-in.
- Pages in the panel show a small picture of each page, and "Add a section" shows sections in groups with a drawing of each.
- A site with five or more pages is asked whether some go together under one name in the menu.
- The stars background twinkles all over, not only a few of its stars.
- A scooter in colour drives through the terminal while `npm create vb-scoot` downloads. Small or plain terminals get plain lines.
- Ctrl+C during the download leaves no half-made folder behind.
- The little scooter never rolls back when an answer brings new questions, and "The kind of site" keeps its place in the count. `vbs back` reaches it again.
- Every question shows the form of its answer: a number, several numbers, JSON or plain text. The first one says that everything goes into one answer.

## 0.6.2

- The README shows four results, real questions with their answers, a refusal, and some of the components.
- The page of the starter on npm says what it does, how to begin and where to find help.
- The starter says honestly that getting everything can take a few minutes.

## 0.6.1

- **Every command and every topic in one place.** `vbs docs commands` lists all commands by what you want to do; four were missing. `vbs docs` lists every topic with what it is about. Each command has its own help: `vbs docs image` or `vbs image --help`. The name of a list, such as `vbs docs customers`, shows its fields and its address.
- Words from other tools lead to the right command: "add", "serve" or "publish" say what it is called here.
- **Clearer help with pictures.** Each place says which picture fits there and how large it should be. A picture you added before is put in its place by its name: `vbs image fresh-bread --at home/hero`. A model can now do this too.
- **Nothing gets lost without a word.** The guide says which field it left out and why, also when you answer a list a second time. More than 20 rows, a row without a name, and fields a list does not have are named instead of dropped.
- The notes of a customer are kept, whatever kind of text they are called.
- **The app refuses a field it does not have** and says which ones there are; before, it saved the rest and said nothing. A program that sent extra fields to `/api/…` gets an error now. A visitor's form is still saved, and `vbs dev` says in its window what was left out.
- Adding a folder of pictures names every file it leaves out, also HEIC photos and those after the 60th.
## 0.6.0

- Put it online: a step-by-step flow in the scooter menu and `vbs deploy`, for websites on Cloudflare Pages and web apps on Cloudflare Workers with D1. It stops safely, goes on from where it stopped, and can make the first admin of the panel.
- Tables in the panel: a page to see and change records, and to add fields. Values keep their kinds, lists and dates stay right, and a list can be downloaded as CSV.
- `vbs pull` brings changes made in the panel into the files of the project. A deploy stops before building or sending anything when the live site's tables were changed in the panel and the project does not have those changes yet.

## 0.5.0

- **Everybody can use the site.** Every finished page is read once at each `vbs build`, also the parts you write yourself: headings, labels, names of buttons, descriptions, the language. Colours, keyboard, forms and calm movement were taken care of already. New: a button that stops what moves without an end, mistakes said at their field, more contrast for who asks for it, and `vbs set lang fr`. `vbs docs access`
- **Privacy, terms and cookies in one question.** `vbs set legal eu`, `global` or `pages`. The privacy page and the terms are written from what the site really does: what its forms ask, where that goes, and which cookies there are. Five designs of each, in the colours and type of your site. Forms link to the privacy page, and every page links to both.
- **24 cookie banners** at the corners, in the middle, as a bar or at the top, with a cookie, a shield, a lock or no icon. All float above everything else. For Europe with accept all, reject all and choose; for others with accept and reject. Yes and no look the same, nothing is ticked beforehand, and people change their mind with the link at the end of every page or with the switches on the privacy page. `vbs docs consent`.
- **Nothing counts visitors before they say yes.** This also changes sites with Google Tag Manager: it is no longer loaded until there is a banner and a yes. Set one with `vbs set legal eu` or `global`.
- **You read the legal pages yourself.** You are responsible for their words, so the real site cannot be made until you confirm both pages: with a button at the end of each page in the preview, or with `vbs confirm`. A model has no command for it. When the words change, or what the site does, you are asked again.
- **No dull pages.** A page without a big picture begins with the background of the site, the guide suggests a text next to a picture on longer pages, and `vbs doctor` says which pages are only words.
- The picture for a shared page shows its own photo and no longer repeats the name of the business. A file you put at `public/images/og/<page>.png` is left alone.
- **Lists start with what you named.** The classes, machines or events in your description are put into the database, locally and online, so nobody types them again. What you did not say about them stays empty, and only a list that is still empty is filled. Never for people, or for what visitors send.
- A class on "Saturday" has a day of the week, not a date.
- A long text such as the notes of a customer is kept, also when the app has a list with the same name.
- **A request says who is asking.** When a repair or a rental belongs to a customer, the form for visitors asks for a name, an email and a phone number. The team links the customer later, or leaves the contact empty when it adds the row itself. `vbs doctor` warns about a form that asks for nobody.
- A page can hold several lists, such as the open repairs and the parts, and gets them by itself when its description speaks of them.
- A linked row is called by its person: "Lina, city" instead of "city". Names of a list somebody may not read are no longer sent along with another list.
- **The guide asks for the content a page needs.** What happens after a request, what to bring, why people choose you: what you did not say yet is asked once, for all pages together. The answers are used on the page they belong to. Nothing is made up when there is no answer.
- **No more empty pages.** Every page for visitors says something: a home page more, a contact or a form page less, but never only a title and a form. The guide proposes a plan for each page and refuses a page that would say almost nothing. If you want it short: `vbs set short:contact yes`.
- A page is about its own subject: the guide says which subjects have a page of their own, and an entry about what only your team works with, such as parts in stock, is left out.
- People sign up on the page of the thing they sign up for: "courses" gets the form for its signups. A page has one form, not two.
- Things you offer are no longer numbered like steps, and a list closed to visitors is not proposed for their pages.
- **Forms have a look of their own.** 13 drop-downs, 8 ways to pick one of a few and 7 checkboxes, in the colours and corners of the site. Each look brings what fits; `vbs set dropdowns`, `choices` and `checks` change it. A question with up to 5 short answers now shows them all at once.
- A form stands next to a few words and the ways to reach you, not next to an empty half. Without them it stands in the middle.
- Lists begin with the name, show prices with their currency, and make the price stand out. For the team they are a table.
- The button at the top leads to what the home page asks people to do, and the menu keeps the order of your pages, with contact at the end.
- A page can take two lists by writing "records, records". The opening hours are no longer missed on every page, and a price that stands in a list counts as shown.
- A route of your own starts closed: only people who sign in may open it. `vbs docs routes` says how to open it.
- `vbs docs api` says how to read and change the rows of a list, and a section is told which titles its page has already.
- For bookings and rentals the guide says that your team confirms them: the site does not check by itself whether something is free.

## 0.4.0

- **Twice as much to choose from:** 84 kinds of sections (42 before), 259 designs, 72 page tops, 12 headers, 10 footers, 21 backgrounds, 60 icons and 27 shared parts. New kinds are for hotels, courses, shops, workshops, clinics, events, clubs and software, for example rooms, a class timetable, a recipe, a price per delivery area, or a plan for the day. The guide still shows a short list that fits what you said, so the questions stay short.
- A business with two addresses shows both, each with its own link to the map.
- "From" before a price must be in your words. A smallest order or a delivery charge is never shown as the price of a thing.
- The number in the contact section opens the WhatsApp chat when you order by chat, and a menu ends with a button to order.
- `vbs doctor` warns when two sections of a page say the same thing, and when a price you gave is nowhere on the site.
- Fixed: the dark frame around a film had no colour.
- **Web apps get their forms.** A page for bookings, class signups or repairs gets the form for it, each page its own. Before, a site had one form at most.
- The guide takes up to 8 pages and 10 lists in one answer (6 before).
- A class or an event keeps its own day, time and teacher. They can no longer come from something else you said.
- A section that only repeats another one is not taken. The guide names things you said that the page does not say yet.
- A visitor is never asked for the state of their own request, a list of things always has names, and a word in another alphabet is not taken.
- **A visitor can no longer confirm or pay their own booking.** What only your team decides is ignored when a visitor sends it. Before, someone who knew how could send it along with the form.
- A form can only fill a list that visitors send to, never your list of machines. When a list comes after its page, the page still gets the form, with a name and an email address so your team can answer.
- What you say later is asked for alone: pages and lists that are there already stay as they are.
- **Prices, dates and class times find their page.** The guide knows which page each of them belongs to and tells the model what that page does not say yet. When there is no place for it, the page gets a timetable, a list of dates, or questions and answers. A timetable is only right with every class in it, and an event needs a date you gave. `vbs doctor` now also names lost prices in web apps.
- **People choose the class they sign up for.** A form can offer the names of a list that stays closed to visitors, when what you said asks for it ("which class"). Names of people are never offered.
- "AED 180, plus the AED 60 day pass" is not taken when these are two offers of their own.
- A text that was stopped at its limit ends with a whole sentence.
- A menu with very many pages stays behind the menu button, also on a computer. It used to run off the screen.
- **A way to order.** When nobody gave a phone, WhatsApp or email, the guide asks how visitors should reach the business. The WhatsApp link can now be used on every section, and `vbs doctor` warns when a site has no way to get in touch. A model that rides alone is never asked for the number.
- **Long descriptions are read whole.** A model that writes a section now sees up to 2,800 characters of what you said, and 5,000 for a price list. It used to see 1,300, so the end of a long menu was left out. A menu can have 8 groups in place of 4.
- "The single home page" means one page.
- "Same day delivery" in your words also allows "same-day delivery" on the site.
- When you give a WhatsApp number and never mention calls, order buttons open the chat: no phone call, and no detour past the contact section. The button at the end of every page opens it too. The contact section always shows the number and the email you gave.
- A price list with more than ten prices goes on the site whole, not only as a few cards.
- When a model writes "left out" as the email or the hours, nothing is shown. A sentence repeated under every dish is taken off.
- An event needs a day or a date, so a service that is always there is no longer listed as an event "today".
- A colour you name picks the palette that is closest to it. "Green" used to pick a blue one with some green in it.
- Fixed: the highlight design that lights up word by word painted a gradient over the whole page and hid its own words.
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
