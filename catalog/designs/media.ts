// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { Designs } from "./index.ts";

// Designs for sections about people and pictures.

export const MEDIA = {
  partners: {
    row: { says: "the names in a quiet row" },
    slider: { says: "the names glide past without an end", min: 4, top: "band", bottom: "band", move: "glide" },
  },
} satisfies Designs;
