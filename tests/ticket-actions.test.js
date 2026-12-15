import test from "node:test";
import assert from "node:assert/strict";
import { joinTicket } from "../src/ticket-actions.js";

test("a student can join the waiting line without printing", () => {
  const state = { tickets: [{ id: "ticket", status: "printing" }] };
  joinTicket(state, "ticket", false, "now");
  assert.equal(state.tickets[0].status, "waiting");
  assert.equal(state.tickets[0].printedAt, undefined);
});

test("printing joins the line and records the print step", () => {
  const state = { tickets: [{ id: "ticket", status: "printing" }] };
  joinTicket(state, "ticket", true, "now");
  assert.equal(state.tickets[0].status, "waiting");
  assert.equal(state.tickets[0].printedAt, "now");
});
