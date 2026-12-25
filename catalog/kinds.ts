// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

import type { SectionKind } from "./index.ts";

// Newer kinds of sections. Same rules as in index.ts: `says` is what a model reads when it chooses, `facts` marks what must
// come from the user.

export const KINDS = {} as const satisfies Record<string, SectionKind>;
