import test from "node:test";
import assert from "node:assert/strict";
import { getIssuanceState, localDateKey } from "../issuance-limit.js";

test("allows 250 tickets independently for morning and afternoon", () => {
  const morning = new Date(2026, 10, 4, 11, 59);
  const afternoon = new Date(2026, 10, 4, 12, 0);
  const queue = { sequenceDate: localDateKey(morning), next: 251, quotaDate: localDateKey(morning), quotaCounts: { AM: 250, PM: 0 } };
  assert.equal(getIssuanceState(queue, morning).remaining, 0);
  assert.equal(getIssuanceState(queue, afternoon).remaining, 250);
  assert.equal(getIssuanceState(queue, afternoon).nextNumber, 251);
});

test("does not transfer unused morning capacity to afternoon", () => {
  const afternoon = new Date(2026, 10, 4, 15);
  const queue = { sequenceDate: localDateKey(afternoon), next: 261, quotaDate: localDateKey(afternoon), quotaCounts: { AM: 10, PM: 250 } };
  assert.equal(getIssuanceState(queue, afternoon).remaining, 0);
});

test("resets both limits and numbering on the next local day", () => {
  const date = new Date(2026, 10, 5, 8);
  const queue = { sequenceDate: "2026-11-04", next: 501, quotaDate: "2026-11-04", quotaCounts: { AM: 250, PM: 250 }, tickets: [], history: [] };
  const state = getIssuanceState(queue, date);
  assert.equal(state.remaining, 250);
  assert.equal(state.nextNumber, 1);
});

test("migration accounts for cleared same-day tickets conservatively", () => {
  const date = new Date(2026, 10, 4, 9);
  const state = getIssuanceState({ sequenceDate: localDateKey(date), next: 251, tickets: [], history: [] }, date);
  assert.equal(state.remaining, 0);
});
