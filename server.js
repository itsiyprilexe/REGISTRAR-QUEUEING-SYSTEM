import { createServer } from "vite";
import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { resolve } from "node:path";
import { createHostVoice } from "./host-voice.js";
import { createEmailNotifications } from "./email-notifications.js";
import { loadEmailCredentials } from "./email-credentials.js";
import { markQueueReminders, formatQueueReminder, formatQueueReceipt, completedTransactions } from "./queue-reminders.js";
import { hasActiveStudentTicket } from "./student-queue.js";
import { getIssuanceState } from "./issuance-limit.js";

const host = process.env.QUEUE_HOST || "127.0.0.1";
const dataFile = resolve(process.env.QUEUE_DATA_FILE || "queue-data.json");
const dayKey = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const hostVoice = createHostVoice();
const emailNotifications = createEmailNotifications(loadEmailCredentials());
console.log(hostVoice.available
  ? "Automatic voice: ready on this computer's default speakers."
  : "Automatic voice: unavailable. Check Windows speech settings and restart the server.");
const sendState = (staff = false) => ({
  ...queue,
  tickets: staff ? queue.tickets : queue.tickets.map(({ studentNumber, phone, email, ...ticket }) => ticket),
  history: staff ? queue.history : [],
  businessDate: dayKey(),
  hostVoiceAvailable: hostVoice.available,
  emailConfigured: emailNotifications.configured,
});
let queue = {
  next: 1,
  tickets: [],
  history: [],
  revision: 0,
  sequenceDate: dayKey(),
};
if (existsSync(dataFile)) {
  try {
    const saved = JSON.parse(readFileSync(dataFile, "utf8"));
    if (
      Array.isArray(saved.tickets) &&
      Number.isSafeInteger(saved.next) &&
      Number.isSafeInteger(saved.revision)
    )
      queue = saved;
    else throw Error("Invalid queue data");
  } catch (error) {
    console.error("Cannot read queue-data.json:", error.message);
    process.exit(1);
  }
}
if (!Array.isArray(queue.history)) queue.history = [];
// Migrate older state before deleting already-served tickets.
if (!queue.sequenceDate) {
  const lastIssued = queue.tickets
    .filter((t) => t.createdAt)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
  queue.sequenceDate = lastIssued
    ? dayKey(new Date(lastIssued.createdAt))
    : dayKey();
}
if (queue.tickets.some((t) => t.status === "served")) {
  queue.tickets = queue.tickets.filter((t) => t.status !== "served");
  queue.revision++;
  const temporaryFile = `${dataFile}.tmp`;
  writeFileSync(temporaryFile, JSON.stringify(queue, null, 2));
  renameSync(temporaryFile, dataFile);
}
function apiPlugin(page) {
  return {
    name: "shared-queue-api",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split("?")[0];
        if (path === "/queue-data.json" || path?.toLowerCase().includes(".gmail-credentials.xml")) {
          res.statusCode = 404;
          return res.end();
        }
        if (path === "/" && page !== "index.html") {
          req.url = `/${page}`;
          return next();
        }
        if (path !== "/api/queue") return next();
        res.setHeader("Content-Type", "application/json");
        res.setHeader("Cache-Control", "no-store");
        if (req.method === "GET") return res.end(JSON.stringify(sendState(page === "staff.html")));
        if (req.method !== "POST") {
          res.statusCode = 405;
          return res.end(JSON.stringify({ error: "Method not allowed" }));
        }
        let body = "";
        req.on("data", (chunk) => {
          body += chunk;
          if (body.length > 2_000_000) req.destroy();
        });
        req.on("end", () => {
          try {
            const proposed = JSON.parse(body);
            if (proposed.revision !== queue.revision) {
              res.statusCode = 409;
              return res.end(
                JSON.stringify({ error: "Queue changed, retrying." }),
              );
            }
            if (
              !Array.isArray(proposed.tickets) ||
              !Number.isSafeInteger(proposed.next) ||
              proposed.next < 1
            ) {
              res.statusCode = 400;
              return res.end(JSON.stringify({ error: "Invalid queue data." }));
            }
            const newTicket = proposed.tickets.some(
              (ticket) =>
                !queue.tickets.some((previous) => previous.id === ticket.id),
            );
            if (newTicket && proposed.businessDate !== dayKey()) {
              res.statusCode = 409;
              return res.end(
                JSON.stringify({ error: "Day changed, retrying." }),
              );
            }
            const existingIds = new Set(queue.tickets.map((ticket) => ticket.id));
            const addedTickets = proposed.tickets.filter((ticket) => !existingIds.has(ticket.id));
            const issuance = getIssuanceState(queue);
            if (addedTickets.length > 1) {
              res.statusCode = 400;
              return res.end(JSON.stringify({ error: "Please request one ticket at a time." }));
            }
            if (addedTickets.length && issuance.remaining <= 0) {
              res.statusCode = 422;
              return res.end(JSON.stringify({ error: issuance.nextNumber > 500 ? "The daily limit of 500 tickets has been reached. Please return tomorrow." : `The ${issuance.period} limit of 250 tickets has been reached. Please return ${issuance.period === "AM" ? "this afternoon" : "tomorrow"}.` }));
            }
            if (addedTickets.length && (addedTickets[0].number !== `REQ-${String(issuance.nextNumber).padStart(3, "0")}` || proposed.next !== issuance.nextNumber + 1)) {
              res.statusCode = 409;
              return res.end(JSON.stringify({ error: "Queue changed, retrying." }));
            }
            const seenTickets = [...queue.tickets];
            for (const ticket of addedTickets) {
              if (typeof ticket.studentNumber !== "string" || !ticket.studentNumber.trim()) {
                res.statusCode = 422;
                return res.end(JSON.stringify({ error: "Enter a student number before requesting a ticket." }));
              }
              if (hasActiveStudentTicket(seenTickets, ticket.studentNumber)) {
                res.statusCode = 422;
                return res.end(JSON.stringify({ error: "This student already has an active queue number. Please wait until it is served or marked absent." }));
              }
              if (emailNotifications.isSender(ticket.email)) {
                res.statusCode = 422;
                return res.end(JSON.stringify({ error: "Please enter your own email address. The registrar's sending address cannot receive student notifications." }));
              }
              seenTickets.push(ticket);
            }
            const newRecords = [];
            for (const previous of queue.tickets) {
              const updated = proposed.tickets.find(
                (ticket) => ticket.id === previous.id,
              );
              if (
                previous.status === "serving" &&
                (!updated || updated.status === "skipped")
              ) {
                newRecords.push({
                  ticketId: previous.id,
                  number: previous.number,
                  service: previous.service,
                  studentNumber: previous.studentNumber || "",
                  email: previous.email || "",
                  counter: previous.counter || "Counter 01",
                  issueDate:
                    previous.issueDate || dayKey(new Date(previous.createdAt)),
                  issuedAt: previous.createdAt,
                  calledAt: previous.calledAt || null,
                  outcome: updated ? "absent" : "served",
                  completedAt: new Date().toISOString(),
                  reportDate: dayKey(),
                });
              }
              if (
                previous.status === "printing" &&
                updated?.status === "serving"
              ) {
                res.statusCode = 409;
                return res.end(
                  JSON.stringify({
                    error: "The visitor must finish the ticket step before being called.",
                  }),
                );
              }
            }
            const { businessDate, hostVoiceAvailable, emailConfigured, ...persisted } = proposed;
            const next = {
              ...persisted,
              next: addedTickets.length ? issuance.nextNumber + 1 : queue.next,
              sequenceDate: addedTickets.length ? issuance.day : queue.sequenceDate,
              quotaDate: addedTickets.length ? issuance.day : queue.quotaDate,
              quotaCounts: addedTickets.length ? { ...issuance.counts, [issuance.period]: issuance.counts[issuance.period] + 1 } : queue.quotaCounts,
              history: [...queue.history, ...newRecords],
              tickets: persisted.tickets.filter((ticket) => ticket.status !== "served").map((ticket) => {
                const previous = queue.tickets.find((item) => item.id === ticket.id);
                const { studentNumber, phone, email, reminderSentAt, reminderSentPositions, ...visible } = ticket;
                return { ...visible, studentNumber: previous ? previous.studentNumber : studentNumber, email: previous ? previous.email : email, reminderSentAt: previous?.reminderSentAt, reminderSentPositions: previous?.reminderSentPositions };
              }),
              revision: queue.revision + 1,
            };
            const reminders = markQueueReminders(queue, next, emailNotifications.configured);
            const temporaryFile = `${dataFile}.tmp`;
            writeFileSync(temporaryFile, JSON.stringify(next, null, 2));
            renameSync(temporaryFile, dataFile);
            const previousQueue = queue;
            const previousAnnouncementId = queue.announcement?.id;
            queue = next;
            for (const ticket of queue.tickets) {
              const previous = previousQueue.tickets.find((item) => item.id === ticket.id);
              if (previous?.status === "printing" && ticket.status === "waiting") {
                emailNotifications.notify(ticket.email, formatQueueReceipt(ticket), ticket.number, { kind: "receipt" });
              }
              if (previous?.status === "serving" && ticket.status === "skipped") {
                emailNotifications.notify(previous.email, `Registrar queue: ${ticket.number} was marked absent. Please get a new number.`, ticket.number, { kind: "absent" });
              }
            }
            for (const reminder of reminders) {
              emailNotifications.notify(reminder.email, formatQueueReminder(reminder), reminder.number, { kind: "reminder" });
            }
            for (const completed of completedTransactions(previousQueue, queue)) {
              emailNotifications.notify(completed.email, `Registrar queue: Your transaction for ${completed.number} has been marked as served. Thank you for visiting the registrar.`, completed.number, { kind: "completed" });
            }
            if (
              queue.announcement?.id &&
              queue.announcement.id !== previousAnnouncementId
            ) {
              const calledTicket = queue.tickets.find(
                (ticket) =>
                  ticket.id === queue.announcement.ticketId &&
                  ticket.status === "serving",
              );
              if (calledTicket) {
                hostVoice.announce(calledTicket);
                emailNotifications.notify(calledTicket.email, `Your queue number ${calledTicket.number} has been called. Please proceed to ${calledTicket.counter}.`, calledTicket.number, { kind: "call" });
              }
            }
            res.end(JSON.stringify(sendState(page === "staff.html")));
          } catch (error) {
            console.error("Queue save failed:", error.message);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: "Unable to save queue." }));
          }
        });
      });
    },
  };
}
const apps = [
  {
    name: "Student kiosk",
    port: Number(process.env.QUEUE_BASE_PORT || 5180),
    page: "index.html",
  },
  {
    name: "Public display",
    port: Number(process.env.QUEUE_BASE_PORT || 5180) + 1,
    page: "display.html",
  },
  {
    name: "Staff dashboard",
    port: Number(process.env.QUEUE_BASE_PORT || 5180) + 2,
    page: "staff.html",
  },
];
const servers = [];
try {
  for (const app of apps) {
    const server = await createServer({
      configFile: false,
      cacheDir: resolve("node_modules", ".vite", `queue-${app.port}`),
      plugins: [apiPlugin(app.page)],
      server: { host, port: app.port, strictPort: true, hmr: false },
      appType: "spa",
    });
    servers.push(server);
    await server.listen();
    console.log(`${app.name}: http://localhost:${app.port}/`);
  }
} catch (error) {
  console.error("Could not start all queue apps:", error.message);
  await Promise.all(servers.map((s) => s.close()));
  process.exit(1);
}
async function shutdown() {
  await Promise.all(servers.map((s) => s.close()));
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
