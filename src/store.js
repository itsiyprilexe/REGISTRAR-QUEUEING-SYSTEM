const listeners = new Set();
let cached = { next: 1, tickets: [], revision: -1 };
let connected = false;
export function makeId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  if (globalThis.crypto?.getRandomValues)
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}
export const services = [
  "COR - Certificate of Record",
  "TOR - Transcript of Record",
  "Clearance Processing",
  "General Inquiry",
];
export const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export const number = (sequence) => `REQ-${String(sequence).padStart(3, "0")}`;
export const time = (date) =>
  date
    ? new Date(date).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";
export const today = (date) =>
  new Date(date).toDateString() === new Date().toDateString();
export const getState = () => cached;
function publish(state) {
  if (state.revision < cached.revision) return;
  const changed =
    state.revision !== cached.revision ||
    state.hostVoiceAvailable !== cached.hostVoiceAvailable ||
    state.emailConfigured !== cached.emailConfigured;
  cached = state;
  if (changed) listeners.forEach((callback) => callback());
}
async function readQueue() {
  const response = await fetch("/api/queue", { cache: "no-store" });
  if (!response.ok) throw Error("Queue service unavailable.");
  return response.json();
}
async function refresh() {
  try {
    const state = await readQueue();
    const wasConnected = connected;
    connected = true;
    publish(state);
    if (!wasConnected) connectionNotice(false);
  } catch {
    if (connected || cached.revision < 0) connectionNotice(true);
    connected = false;
  }
}
function connectionNotice(isOffline) {
  let notice = document.querySelector("#connection-notice");
  if (!notice) {
    notice = document.createElement("div");
    notice.id = "connection-notice";
    notice.setAttribute("role", "status");
    notice.style.cssText =
      "position:fixed;top:0;left:0;right:0;background:#9b3b29;color:white;padding:10px;text-align:center;z-index:99;font:600 14px Arial";
    document.body.append(notice);
  }
  notice.textContent =
    "Queue connection lost. Start the local server to reconnect.";
  notice.hidden = !isOffline;
}
export async function update(mutator) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const state = await readQueue();
    const result = mutator(state);
    const response = await fetch("/api/queue", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(state),
    });
    if (response.status === 409) continue;
    if (!response.ok) {
      const detail = await response.json().catch(() => ({}));
      throw Error(detail.error || "Unable to save the queue.");
    }
    publish(await response.json());
    return result;
  }
  throw Error("The queue is busy. Please try again.");
}
export function subscribe(callback) {
  listeners.add(callback);
}
refresh();
setInterval(refresh, 1000);
export const waiting = (state) =>
  state.tickets.filter((t) => t.status === "waiting");
export const counters = [
  "Counter 01",
  "Counter 02",
  "Counter 03",
  "Counter 04",
  "Counter 05",
  "Counter 06",
];
export const serving = (state, counter) =>
  state.tickets.find(
    (t) =>
      t.status === "serving" &&
      (!counter || (t.counter || "Counter 01") === counter),
  );
export const activeCount = (state) =>
  state.tickets.filter((t) => t.status === "serving").length;
export const estimateWait = (waitingAhead, active) =>
  Math.ceil(Math.max(0, waitingAhead + active - (counters.length - 1)) / counters.length) * 5;
export const notify = (message) => {
  const el = document.querySelector("#toast");
  if (el) {
    el.textContent = message;
    el.classList.add("visible");
    clearTimeout(notify.timer);
    notify.timer = setTimeout(() => el.classList.remove("visible"), 3500);
  }
};
export function shell(active, content) {
  return `<div class="app"><aside class="sidebar"><a class="brand" href="http://localhost:5180/" aria-label="Registrar Queue home"><span class="brand-icon">R<span>•</span></span><span><strong>Registrar</strong><small>QUEUE MANAGEMENT</small></span></a><div class="nav-label">WORKSPACE</div><nav aria-label="Main navigation"><a class="${active === "kiosk" ? "active" : ""}" href="http://localhost:5180/">▦ <span>Get a number</span></a><a class="${active === "display" ? "active" : ""}" href="http://localhost:5181/">▣ <span>Queue display</span></a><a class="${active === "staff" ? "active" : ""}" href="http://localhost:5182/">◫ <span>Staff dashboard</span></a></nav><div class="sidebar-note"><span>✳</span><strong>A better way to wait.</strong><p>Helping every visit feel a little more organized.</p></div></aside><main><header class="topbar"><div>Registrar office <span>/</span> ${active === "kiosk" ? "Student kiosk" : active === "display" ? "Queue display" : "Staff dashboard"}</div><div class="top-date">${new Date().toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", year: "numeric" })}</div></header><div class="content">${content}<footer><span>REGISTRAR QUEUE SYSTEM</span><span>Simple service, in the right order.</span></footer></div></main></div><div id="toast" class="toast" role="status" aria-live="polite"></div>`;
}
export const liveBadge = '<span class="live"><i></i> LIVE QUEUE</span>';
