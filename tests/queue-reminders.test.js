import test from "node:test";
import assert from "node:assert/strict";
import { markQueueReminders, formatQueueReminder, formatQueueReceipt, completedTransactions } from "../queue-reminders.js";

const waiting = (id) => ({ id, number: `REQ-${id}`, status: "waiting" });
const target = (status = "waiting") => ({ ...waiting("target"), status, email: "student@example.com" });
const state = (tickets) => ({ tickets });

test("queue receipt identifies the student's number and service", () => {
  const receipt = formatQueueReceipt({ number: "REQ-030", service: "COR - Certificate of Record" });
  assert.match(receipt, /Ticket number: REQ-030/);
  assert.match(receipt, /Service: COR - Certificate of Record/);
});

test("reminds once at each position from five to one", () => {
  let before = state([...Array.from({ length: 6 }, (_, i) => waiting(String(i))), target()]);
  for (let expected = 5; expected >= 1; expected--) {
    const after = state(before.tickets.slice(1).map((t) => ({ ...t })));
    const reminders = markQueueReminders(before, after, true);
    assert.deepEqual(reminders.map((r) => r.peopleAhead), [expected]);
    assert.deepEqual(markQueueReminders(after, after, true), []);
    before = after;
  }
});

test("a newly printed ticket receives a reminder if one to five people are ahead", () => {
  const before = state([waiting("1"), waiting("2"), target("printing")]);
  const after = state(before.tickets.map((t) => ({ ...t, status: "waiting" })));
  const reminders = markQueueReminders(before, after, true);
  assert.deepEqual(reminders.map((r) => r.peopleAhead), [2]);
  assert.deepEqual(reminders[0].numbersAhead, ["REQ-1", "REQ-2"]);
  assert.match(formatQueueReminder(reminders[0]), /REQ-1, REQ-2/);
});

test("does not send when disabled or no one is ahead", () => {
  const next = state([target()]);
  assert.deepEqual(markQueueReminders(state([]), next, false), []);
  assert.deepEqual(markQueueReminders(state([]), next, true), []);
});

test("an earlier five-ahead reminder is not repeated after upgrade", () => {
  const student = { ...target(), reminderSentAt: "earlier" };
  const before = state([waiting("0"), ...Array.from({ length: 5 }, (_, i) => waiting(String(i + 1))), student]);
  const after = state(before.tickets.slice(1).map((t) => ({ ...t })));
  assert.deepEqual(markQueueReminders(before, after, true), []);
});

test("completion notification only applies to a serving ticket removed from the queue", () => {
  const active = { ...target("serving"), number: "REQ-030" };
  assert.deepEqual(completedTransactions(state([active]), state([])), [{ email: "student@example.com", number: "REQ-030" }]);
  assert.deepEqual(completedTransactions(state([active]), state([{ ...active, status: "skipped" }])), []);
  assert.deepEqual(completedTransactions(state([target("waiting")]), state([])), []);
});
