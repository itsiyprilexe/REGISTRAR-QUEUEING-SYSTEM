import { spawn } from "node:child_process";
import { rmSync } from "node:fs";
const child = spawn(process.execPath, ["server.js"], {
  env: {
    ...process.env,
    QUEUE_BASE_PORT: "5280",
    QUEUE_DATA_FILE: "queue-test.json",
  },
  stdio: ["ignore", "pipe", "inherit"],
});
const req = (port, options) =>
  fetch(`http://127.0.0.1:${port}/api/queue`, options);
try {
  await new Promise((ok, fail) => {
    let text = "";
    child.stdout.on("data", (chunk) => {
      text += chunk;
      if (text.includes("Staff dashboard:")) ok();
    });
    child.on("exit", (c) => fail(Error(`Server exited ${c}`)));
    setTimeout(() => fail(Error("Startup timeout")), 15000);
  });
  for (const port of [5280, 5281, 5282]) {
    let response = await fetch(`http://127.0.0.1:${port}/`);
    let html = await response.text();
    let expected =
      port === 5280 ? "kiosk.js" : port === 5281 ? "display.js" : "staff.js";
    if (!response.ok || !html.includes(expected))
      throw Error(`Wrong page on ${port}`);
  }
  const initial = await (await req(5280)).json();
  const ticket = {
    id: "test",
    number: "REQ-001",
    service: "Document Request",
    status: "waiting",
    createdAt: new Date().toISOString(),
  };
  const response = await req(5280, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...initial, next: 2, tickets: [ticket] }),
  });
  if (!response.ok) throw Error("Issue failed");
  for (const port of [5281, 5282]) {
    let s = await (await req(port)).json();
    if (s.tickets[0]?.number !== "REQ-001") throw Error("Queue not shared");
  }
  const stale = await req(5282, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(initial),
  });
  if (stale.status !== 409) throw Error("Stale update accepted");
  let current = await (await req(5282)).json();
  current.tickets[0].status = "serving";
  let call = await req(5282, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(current),
  });
  if (!call.ok) throw Error("Call failed");
  if ((await (await req(5281)).json()).tickets[0].status !== "serving")
    throw Error("Display not updated");
  console.log(
    "PASS: distinct pages, shared tickets, call updates, and conflict handling",
  );
} finally {
  child.kill();
  try {
    rmSync("queue-test.json");
  } catch {}
}
