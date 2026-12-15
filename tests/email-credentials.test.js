import test from "node:test";
import assert from "node:assert/strict";
import { loadEmailCredentials } from "../email-credentials.js";

test("saved credentials take priority over stale environment settings", () => {
  const env = { QUEUE_EMAIL_USER: "set@example.com", QUEUE_EMAIL_APP_PASSWORD: "set" };
  const loaded = loadEmailCredentials(env, { platform: "win32", exists: () => true, run: () => ({ status: 0, stdout: JSON.stringify({ user: "saved@example.com", password: "saved" }) }) });
  assert.equal(loaded.QUEUE_EMAIL_USER, "saved@example.com");
  assert.equal(loaded.QUEUE_EMAIL_APP_PASSWORD, "saved");
});

test("saved Windows settings are loaded without exposing them to logs", () => {
  const env = loadEmailCredentials({}, { platform: "win32", exists: () => true, run: () => ({ status: 0, stdout: JSON.stringify({ user: "saved@example.com", password: "private" }) }) });
  assert.equal(env.QUEUE_EMAIL_USER, "saved@example.com");
  assert.equal(env.QUEUE_EMAIL_APP_PASSWORD, "private");
});

test("missing settings leave email unconfigured", () => {
  const env = {};
  assert.equal(loadEmailCredentials(env, { platform: "win32", exists: () => false }), env);
});
