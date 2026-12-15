import test from "node:test";
import assert from "node:assert/strict";
import { callNextTicket, recallTicket } from "../src/queue-actions.js";
import { announcementText } from "../src/announcement.js";

test("calling the next printed ticket announces its assigned counter", () => {
  const state = { tickets: [
    { id: "printing", number: "REQ-029", status: "printing" },
    { id: "waiting", number: "REQ-030", status: "waiting" },
  ] };
  callNextTicket(state, "Counter 03", null, "call-1", "2026-11-03T01:00:00Z");
  const called = state.tickets[1];
  assert.equal(called.status, "serving");
  assert.equal(called.counter, "Counter 03");
  assert.equal(state.announcement.ticketId, called.id);
  assert.match(announcementText(called), /counter 3/i);
  assert.equal(state.tickets[0].status, "printing");
});

test("recall repeats the same ticket without advancing the queue", () => {
  const state = { tickets: [
    { id: "current", number: "REQ-030", status: "serving", counter: "Counter 03" },
    { id: "next", number: "REQ-031", status: "waiting" },
  ], announcement: { id: "call-1", ticketId: "current" } };
  recallTicket(state, "Counter 03", "current", "recall-1", "2026-11-03T01:01:00Z");
  assert.equal(state.announcement.id, "recall-1");
  assert.equal(state.announcement.ticketId, "current");
  assert.equal(state.tickets[0].status, "serving");
  assert.equal(state.tickets[1].status, "waiting");
});

test("counter six can call and recall its own visitor", () => {
  const state = { tickets: [{ id: "six", number: "REQ-036", status: "waiting" }] };
  callNextTicket(state, "Counter 06", null, "call-6", "2026-11-03T01:00:00Z");
  assert.equal(state.tickets[0].counter, "Counter 06");
  assert.match(announcementText(state.tickets[0]), /counter 6/i);
  recallTicket(state, "Counter 06", "six", "recall-6", "2026-11-03T01:01:00Z");
  assert.equal(state.announcement.ticketId, "six");
  assert.equal(state.announcement.id, "recall-6");
});
