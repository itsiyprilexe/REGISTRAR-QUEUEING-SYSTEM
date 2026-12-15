import test from "node:test";
import assert from "node:assert/strict";
import { createEmailNotifications, sameEmailAddress } from "../email-notifications.js";

test("student notifications cannot be addressed to the registrar Gmail, including aliases", () => {
  assert.equal(sameEmailAddress("reg.istrar+test@gmail.com", "registrar@googlemail.com"), true);
  assert.equal(sameEmailAddress("student@gmail.com", "registrar@gmail.com"), false);
  let sent = false;
  const service = createEmailNotifications({ QUEUE_EMAIL_USER: "registrar@gmail.com", QUEUE_EMAIL_APP_PASSWORD: "test" }, () => ({ sendMail() { sent = true; } }));
  service.notify("reg.istrar+test@gmail.com", "Update", "REQ-001");
  assert.equal(sent, false);
});

test("email is disabled without sender credentials", () => {
  let started = false;
  const service = createEmailNotifications({}, () => { started = true; });
  service.notify("student@example.com", "Test");
  assert.equal(service.configured, false);
  assert.equal(started, false);
});

test("emails are queued and sent sequentially", async () => {
  const payloads = [];
  const releases = [];
  const service = createEmailNotifications({ QUEUE_EMAIL_USER: "sender@example.com", QUEUE_EMAIL_APP_PASSWORD: "test" }, () => ({
    sendMail(payload) { payloads.push(payload); return new Promise((resolve) => releases.push(resolve)); },
  }));
  service.notify("student@example.com", "Waiting", "REQ-030");
  service.notify("student@example.com", "Counter 02");
  assert.equal(payloads.length, 1);
  assert.equal(payloads[0].to, "student@example.com");
  assert.equal(payloads[0].subject, "Registrar queue update - REQ-030");
  releases[0]();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(payloads.length, 2);
  assert.equal(payloads[1].text, "Counter 02");
  releases[1]();
});

test("authentication errors show only the safe Gmail status", async () => {
  const lines = [];
  const original = console.error;
  console.error = (line) => lines.push(line);
  try {
    const service = createEmailNotifications({ QUEUE_EMAIL_USER: "sender@example.com", QUEUE_EMAIL_APP_PASSWORD: "test" }, () => ({
      async sendMail() { throw Object.assign(new Error("secret"), { code: "EAUTH", response: "535 5.7.8 sensitive details" }); },
    }));
    service.notify("student@example.com", "Waiting");
    await new Promise((resolve) => setImmediate(resolve));
    assert.match(lines[0], /Gmail status: 5\.7\.8/);
    assert.doesNotMatch(lines[0], /sensitive|secret|student@example/);
  } finally { console.error = original; }
});

test("receipt emails have a distinct subject with the queue number", async () => {
  const payloads = [];
  const service = createEmailNotifications({ QUEUE_EMAIL_USER: "sender@example.com", QUEUE_EMAIL_APP_PASSWORD: "test" }, () => ({ async sendMail(payload) { payloads.push(payload); } }));
  service.notify("student@example.com", "Receipt", "REQ-030", { receipt: true });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(payloads[0].subject, "Registrar queue receipt - REQ-030");
});

test("call warnings are clearly distinct from receipts", async () => {
  const payloads = [];
  const service = createEmailNotifications({ QUEUE_EMAIL_USER: "sender@example.com", QUEUE_EMAIL_APP_PASSWORD: "test" }, () => ({ async sendMail(payload) { payloads.push(payload); } }));
  service.notify("student@example.com", "Please proceed to Counter 02.", "REQ-084", { kind: "call" });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(payloads[0].subject, "Your queue number has been called - REQ-084");
});
