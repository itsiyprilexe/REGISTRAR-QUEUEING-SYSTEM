import test from "node:test";
import assert from "node:assert/strict";
import { hasActiveStudentTicket } from "../student-queue.js";

test("student cannot hold two active queue numbers", () => {
  for (const status of ["printing", "waiting", "serving"]) {
    assert.equal(hasActiveStudentTicket([{ studentNumber: "  ab-123 ", status }], "AB-123"), true);
  }
});

test("served or absent students may obtain a new number", () => {
  assert.equal(hasActiveStudentTicket([{ studentNumber: "AB-123", status: "skipped" }], "AB-123"), false);
  assert.equal(hasActiveStudentTicket([{ studentNumber: "AB-123", status: "served" }], "AB-123"), false);
});
