// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 V and Bruno LLC

/** A mistake the person can fix: it says which field and what to do. */
export class Refused extends Error {
  readonly status: 400 | 401 | 403 | 404 | 409 | 429;
  readonly fields: Record<string, string>;
  constructor(status: Refused["status"], message: string, fields: Record<string, string> = {}) { super(message); this.status = status; this.fields = fields; }
}
