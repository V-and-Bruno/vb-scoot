// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

// Words for one section of every kind, for the tests and for looking at designs (node test/look.ts).

type Words = Record<string, unknown>;
const go = { label: "Ask us", to: "/" };
export const SAMPLES: Record<string, Words> = {
  features: { title: "Why people come here", text: "A quiet place with good books and kind people.", items: [["book", "New books every week", "We add what readers ask for, from novels to cookbooks."], ["people", "Kind helpers", "Tell us what you liked, and we find the next one."], ["clock", "Open late", "Come after work. The lights stay on until nine."], ["coffee", "Fresh coffee", "Sit down with a cup and read the first pages."], ["leaf", "A small garden", "Read outside when the weather is mild."]].map(([icon, title, text]) => ({ icon, title, text })) },
  steps: { title: "How it works", text: "Three small steps.", items: [["Come in", "We are next to the park, with parking in front."], ["Choose a book", "Take your time, or ask us for an idea."], ["Take it home", "Keep it for three weeks and bring it back."]].map(([title, text]) => ({ title, text })) },
  pricing: { title: "Prices", text: "Simple and fair.", plans: [{ name: "Reader", price: "AED 0", per: "forever", points: ["Read here", "Free coffee on Sunday"], action: go }, { name: "Member", price: "AED 30", per: "a month", points: ["Borrow five books", "Evening talks", "Free coffee"], action: go }, { name: "Family", price: "AED 70", per: "a month", points: ["Borrow twenty books", "Story hour for children"], action: go }] },
  stats: { title: "In numbers", items: [["4,200", "books"], ["860", "readers"], ["12", "helpers"], ["7", "days a week"]].map(([value, label]) => ({ value, label })) },
  testimonials: { title: "What readers say", items: [["I found a book I had looked for since school.", "Mona Haddad", "Teacher"], ["My children ask to come here every Friday.", "Omar Saleh", "Father of three"], ["The quietest hour of my week, and the best coffee.", "Lina Aziz", "Nurse"], ["They remembered what I liked from last year.", "Sam Reed", "Reader"]].map(([quote, name, role]) => ({ quote, name, role })) },
  team: { title: "The people", text: "They read more than you think.", items: [["Mona", "Founder"], ["Omar", "Finds rare books"], ["Lina", "Story hour"], ["Sam", "Coffee and repairs"]].map(([name, role]) => ({ name, role })) },
  gallery: { title: "A look inside", items: ["one", "two", "three", "four", "five", "six"].map((image) => ({ image })) },
  split: { title: "A house full of stories", text: "The library began in a living room with two shelves. Today it fills a whole house, and every room has its own smell of paper and wood.", points: ["Three reading rooms", "A corner for children", "A garden with benches"], image: "one", action: go },
  faq: { title: "Questions", items: [["Do I need a card?", "No. Your name and phone number are enough."], ["How long can I keep a book?", "Three weeks. Ask us when you need longer."], ["Can I bring my children?", "Please do. There is a corner just for them."]].map(([question, answer]) => ({ question, answer })) },
  contact: { title: "Find us", text: "We are easy to reach.", email: "hello@blueshelf.ae", phone: "+971 50 123 4567", address: "Park Street 4, Ajman", hours: "Every day, 9:00 to 21:00" },
  cta: { title: "Come by this week", text: "The first coffee is on us.", action: go },
  banner: { text: "New: story hour every Friday at four", action: go },
  highlight: { text: "A good book is a door that is always open.", small: "What we believe" },
  bento: { title: "All in one place", text: "More than shelves.", items: [["book", "Books", "Novels, history, food and travel."], ["music", "Music", "Records to listen to in a deep chair."], ["coffee", "Coffee", "Made by Sam, every morning."], ["calendar", "Evenings", "Talks and readings on Thursdays."], ["leaf", "Garden", "Benches under two old trees."]].map(([icon, title, text]) => ({ icon, title, text })) },
  links: { title: "Where to next", text: "Choose a door.", items: [["book", "The books", "See what is on the shelves."], ["calendar", "Evenings", "See who is coming to talk."], ["map", "The way here", "Bus, car or on foot."]].map(([icon, title, text]) => ({ icon, title, text, action: go })) },
  checklist: { title: "What is included", text: "For every member.", points: ["Five books at a time", "Evening talks", "Free coffee", "A seat in the garden", "Help with finding books", "Story hour for children"], action: go },
  compare: { title: "Before and after", left: "Without a card", leftPoints: ["Read here only", "Two hours of light"], right: "With a card", rightPoints: ["Take books home", "Stay as long as you like", "Evenings with writers"] },
  timeline: { title: "Our story", text: "Slow and steady.", items: [["2012", "Two shelves", "In a living room, for neighbours."], ["2016", "A room of its own", "The first thousand books."], ["2021", "The whole house", "With a garden and a kitchen."], ["Today", "Open every day", "And still growing."]].map(([when, title, text]) => ({ when, title, text })) },
  hours: { title: "When we are open", text: "Come early for a quiet hour.", items: [["Monday to Thursday", "9:00 to 21:00"], ["Friday", "14:00 to 21:00"], ["Weekend", "10:00 to 18:00"]].map(([day, time]) => ({ day, time })), action: go },
  menu: { title: "From the kitchen", text: "Small and fresh.", groups: [{ name: "Drinks", items: [{ name: "Coffee", price: "AED 12", text: "From a small roastery" }, { name: "Mint tea", price: "AED 9" }] }, { name: "Something sweet", items: [{ name: "Date cake", price: "AED 18", text: "Baked in the morning" }, { name: "Cookie", price: "AED 7" }] }] },
  partners: { title: "Friends of the library", names: ["Park Street School", "Old Harbour Books", "Mint Press", "The Reading Room", "Paper & Co"] },
  text: { title: "A long story", body: "It began with two shelves.\n\nThen came the neighbours, and then their children." },
};
export const PICTURES = ["one", "two", "three", "four", "five", "six"];
