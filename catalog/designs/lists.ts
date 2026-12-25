// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Designs } from "./index.ts";

// Designs for sections that are lists of words.

export const LISTS = {
  features: {
    cards: { says: "cards side by side" },
    stack: { says: "large cards that pile up on each other while you scroll", bottom: "pile", move: "scroll" },
    rail: { says: "a row of cards to swipe or step through", min: 4, move: "swipe" },
  },
} satisfies Designs;
