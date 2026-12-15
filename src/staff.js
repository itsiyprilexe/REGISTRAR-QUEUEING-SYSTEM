import "./style.css";
import { downloadDailyReport } from "./report.js";
import { callNextTicket, recallTicket } from "./queue-actions.js";
import {
  makeId,
  getState,
  update,
  subscribe,
  waiting,
  serving,
  counters,
  time,
  escape,
  notify,
} from "./store.js";
const app = document.querySelector("#app");
const icon = (content) => `<svg class="staff-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${content}</svg>`;
const icons = {
  call: icon('<path d="M3 11v2a2 2 0 0 0 2 2h2l2 5h3l-2-5h2l7 3V6l-7 3H5a2 2 0 0 0-2 2Z"/><path d="M22 10v4"/>'),
  recall: icon('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'),
  served: icon('<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/>'),
  absent: icon('<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M17 7l4 4m0-4-4 4"/>'),
  printer: icon('<path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-4a3 3 0 0 1 3-3h12a3 3 0 0 1 3 3v4a2 2 0 0 1-2 2h-2"/><path d="M7 14h10v7H7zM17 11h.01"/>'),
};
let reportDate = "";
let activeView = "queue";
let selectedCounter = sessionStorage.getItem("registrar-staff-counter") || "";
if (!counters.includes(selectedCounter)) selectedCounter = "";
function render() {
  const counter = selectedCounter,
    state = getState(),
    queue = waiting(state),
    current = selectedCounter ? serving(state, selectedCounter) : undefined;

  const selectedDate =
    reportDate || state.businessDate || new Date().toLocaleDateString("en-CA");
  const records = (state.history || [])
    .filter((record) => record.reportDate === selectedDate)
    .slice()
    .reverse();
  const servedCount = records.filter(
    (record) => record.outcome === "served",
  ).length;
  const absentCount = records.filter(
    (record) => record.outcome === "absent",
  ).length;

  const list = state.tickets
    .filter((t) =>
      ["printing", "waiting", "serving", "skipped"].includes(t.status),
    )
    .slice()
    .sort((a, b) => {
      const rank = { waiting: 0, printing: 1, serving: 2, skipped: 3 };
      return rank[a.status] - rank[b.status];
    });
  app.innerHTML = /* HTML */ `<header class="staff-topbar"><div class="staff-topbar-inner"><div class="staff-brand"><img src="/nwssu-logo.png" alt="NWSSU logo"><div><strong>NWSSU-Office of the University Registrar</strong><span>QUEUE MANAGEMENT</span></div></div></div></header><div class="staff-only">
      <div class="page-heading">
        <div>
          <h1>${activeView === "queue" ? "Good day, registrar." : "Transactions and reports"}</h1>
          <p>${activeView === "queue" ? "Select your counter to assist students from the shared queue." : "View the current queue and daily transaction records."}</p>
        </div>
        <button type="button" class="staff-view-toggle" id="staff-view-toggle">${activeView === "queue" ? "View transactions and reports" : "Back to queue controls"}</button>
      </div>
      <div class="staff-layout" ${activeView === "queue" ? "" : "hidden"}>
        <div>
          <div class="staff-summary"><section class="staff-current">
            <div>
              <span class="label">NOW SERVING</span>
              <div class="staff-number">
                ${current ? escape(current.number) : "—"}
              </div>
              ${current ? `<p>${escape(current.service)}</p>` : ""}
            </div>
            <div class="staff-counter">
              <span>ASSIGNED COUNTER</span
              ><strong>${selectedCounter || "Select a counter"}</strong
              ><small
                >${!selectedCounter ? "Choose your counter below" : current ? "Please assist the visitor" : "Ready for the next visitor"}</small
              >
            </div>
          </section>
          <section class="next-in-line">
            <div class="next-in-line-content"><span>NEXT IN LINE</span><strong>${queue[0] ? escape(queue[0].number) : "No visitors waiting"}</strong><small>${queue[0] ? escape(queue[0].service) : "New tickets will appear here"}</small></div>
            <div class="waiting-count"><strong>${queue.length}</strong><span>${queue.length === 1 ? "person waiting" : "people waiting"}</span></div>
          </section></div>
          <section class="panel control-panel">
            <div class="section-top">
              <div>
                <span class="eyebrow">QUEUE CONTROLS</span>
                <h2>Manage the line</h2>
              </div>
            </div>
            <div class="counter-heading"><strong>Select your counter</strong></div>
            <div
              class="counter-selector"
              role="group"
              aria-label="Select a counter"
            >
              ${counters.map((counter) => /* HTML */ `<button class="counter-option ${selectedCounter === counter ? "selected" : ""}" data-counter="${counter}" aria-pressed="${selectedCounter === counter}"><span>${counter}</span>${selectedCounter === counter ? `<span class="counter-selected-icon">${icons.served}</span>` : ""}<strong>${serving(state, counter) ? escape(serving(state, counter).number) : "Available"}</strong><small>${serving(state, counter) ? "Now serving" : "Ready to serve"}</small><span class="counter-action">${selectedCounter === counter ? "Selected" : "Select counter"}</span></button>`).join("")}
            </div>
            <div class="controls">
              <button
                class="primary"
                id="call"
                ${!selectedCounter || !queue.length ? "disabled" : ""}
              >
                ${icons.call}<span class="control-copy"><strong>Call next</strong><small>Call the next visitor in line</small></span></button
              ><button
                class="secondary"
                id="recall"
                ${!current ? "disabled" : ""}
              >
                ${icons.recall}<span class="control-copy"><strong>Recall queue number</strong><small>Repeat the current call</small></span></button
              ><button
                class="secondary"
                id="complete"
                ${!current ? "disabled" : ""}
              >
                ${icons.served}<span class="control-copy"><strong>Mark as served</strong><small>Complete the current visit</small></span></button
              ><button
                class="secondary muted-button"
                id="skip"
                ${!current ? "disabled" : ""}
              >
                ${icons.absent}<span class="control-copy"><strong>Skip / absent</strong><small>Mark the visitor absent</small></span>
              </button>
            </div>
            <p class="help-text staff-control-help" ${selectedCounter && !current && !queue.length && !state.tickets.some((t) => t.status === "printing") ? "hidden" : ""}>
              ${state.tickets.some((t) => t.status === "printing") ? icons.printer : ""}
              <span>
              ${!selectedCounter ? "Select your counter before calling the next number." : current ? (queue.length ? "Recall the current number if the visitor has not arrived. To move on, mark them absent or call the next number." : state.tickets.some((t) => t.status === "printing") ? "Recall the current number if needed. Another visitor is completing the ticket step." : "Recall the current number if needed.") : queue.length ? "Call the next number when your counter is ready." : state.tickets.some((t) => t.status === "printing") ? "A visitor is completing the ticket step before joining the queue." : ""}
              </span>
            </p>
            ${state.revision >= 0 && !state.hostVoiceAvailable ? '<p class="help-text" role="status">Automatic voice is unavailable. Restart the queue server and check the computer’s speakers and Windows speech settings.</p>' : ""}
          </section>
        </div>
      </div>
      <div class="staff-records-view" ${activeView === "records" ? "" : "hidden"}>
      <section class="panel list-panel transaction-panel">
        <div class="list-heading transaction-heading">
          <div>
            <span class="eyebrow">QUEUE ACTIVITY</span>
            <h2>Transaction list <span class="count">${list.length}</span></h2>
          </div>
          ${state.tickets.some((t) => t.status === "printing") ? '<span class="badge printing transaction-heading-status">Awaiting confirmation</span>' : ""}
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>NUMBER / ISSUED</th>
                <th>STUDENT NUMBER</th>
                <th>EMAIL</th>
                <th>TRANSACTION</th>
                <th>ISSUED</th>
                <th>COUNTER</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              ${
                list.length
                  ? list
                      .map(
                        (t) =>
                          /* HTML */ `<tr>
                            <td>
                              <strong>${escape(t.number)}</strong
                              ><small class="issued-date"
                                >${escape(t.issueDate || new Date(t.createdAt).toLocaleDateString())}</small
                              >${t.id === queue[0]?.id ? ' <span class="next-label">NEXT</span>' : ""}
                            </td>
                            <td>${escape(t.studentNumber || "—")}</td>
                            <td>${escape(t.email || "—")}</td>
                            <td>${escape(t.service)}</td>
                            <td>${time(t.createdAt)}</td>
                            <td>
                              ${["serving", "skipped"].includes(t.status) ? escape(t.counter || "Counter 01") : "—"}
                            </td>
                            <td>
                              <span class="badge ${escape(t.status)}"
                                >${{ printing: "Awaiting confirmation", waiting: "Waiting", serving: "Serving", skipped: "Absent" }[t.status]}</span
                              >
                            </td>
                          </tr>`,
                      )
                      .join("")
                  : '<tr><td colspan="7" class="empty">No active transactions.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </section>
      <section
        class="panel list-panel report-panel"
        aria-labelledby="report-title"
      >
        <div class="list-heading report-heading">
          <div>
            <span class="eyebrow">DAILY TRANSACTION RECORDS</span>
            <h2 id="report-title">Daily report</h2>
          </div>
          <div class="report-actions">
            <label for="report-date">Report date</label>
            <input
              type="date"
              id="report-date"
              value="${escape(selectedDate)}"
            />
            <button
              class="secondary"
              id="download-report"
              ${records.length ? "" : "disabled"}
            >
              Download PDF
            </button>
          </div>
        </div>
        <div class="report-totals">
          <span>Served: <strong>${servedCount}</strong></span
          ><span>Absent: <strong>${absentCount}</strong></span
          ><span>Total: <strong>${records.length}</strong></span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>NUMBER / ISSUED</th>
                <th>STUDENT NUMBER</th>
                <th>EMAIL</th>
                <th>TRANSACTION</th>
                <th>COUNTER</th>
                <th>COMPLETED</th>
                <th>OUTCOME</th>
              </tr>
            </thead>
            <tbody>
              ${
                records.length
                  ? records
                      .map(
                        (record) =>
                          /* HTML */ `<tr>
                            <td>
                              <strong>${escape(record.number)}</strong
                              ><small class="issued-date"
                                >${escape(record.issueDate || "—")}</small
                              >
                            </td>
                            <td>${escape(record.studentNumber || "—")}</td>
                            <td>${escape(record.email || "—")}</td>
                            <td>${escape(record.service)}</td>
                            <td>${escape(record.counter)}</td>
                            <td>${time(record.completedAt)}</td>
                            <td>
                              <span
                                class="badge ${record.outcome === "served" ? "served" : "skipped"}"
                                >${record.outcome === "served" ? "Served" : "Absent"}</span
                              >
                            </td>
                          </tr>`,
                      )
                      .join("")
                  : '<tr><td colspan="7" class="empty">No recorded transactions for this date.</td></tr>'
              }
            </tbody>
          </table>
        </div>
      </section>
      </div>
    </div>
    <div id="toast" class="toast" role="status" aria-live="polite"></div>`;
  document.querySelector("#staff-view-toggle").addEventListener("click", () => {
    activeView = activeView === "queue" ? "records" : "queue";
    render();
    window.scrollTo(0, 0);
  });
  document.querySelector("#report-date").addEventListener("change", (event) => {
    reportDate = event.target.value || "";
    render();
  });
  document
    .querySelector("#download-report")
    .addEventListener("click", async () => {
      try {
        await downloadDailyReport(selectedDate, records);
      } catch {
        notify("Unable to create the PDF report. Please try again.");
      }
    });
  document.querySelectorAll("[data-counter]").forEach(
    (b) =>
      (b.onclick = () => {
        selectedCounter = b.dataset.counter;
        sessionStorage.setItem("registrar-staff-counter", selectedCounter);
        render();
      }),
  );
  document.querySelector("#call").onclick = () => {
    if (
      current &&
      !confirm(
        `Mark ${current.number} as absent and call the next number? The absent visitor must get a new number.`,
      )
    )
      return;
    act(
      (state) => callNextTicket(state, counter, current?.id, makeId(), new Date().toISOString()),
      current
        ? "Visitor marked absent and next number called."
        : "Next number called.",
    );
  };
  document.querySelector("#recall").onclick = () => {
    act((state) => {
      recallTicket(
        state,
        counter,
        current?.id,
        makeId(),
        new Date().toISOString(),
      );
    }, "Number recalled.");
  };
  document.querySelector("#complete").onclick = () =>
    act((s) => {
      let t = serving(s, counter);
      if (!t || t.id !== current.id)
        throw Error("The current visitor has changed.");
      s.tickets = s.tickets.filter((ticket) => ticket.id !== t.id);
      if (s.announcement?.ticketId === t.id) s.announcement = null;
    }, "Transaction marked as served.");
  document.querySelector("#skip").onclick = () => {
    if (
      confirm(
        `Mark ${current?.number} as absent? The visitor must get a new number.`,
      )
    )
      act((s) => {
        let t = serving(s, counter);
        if (!t || t.id !== current.id)
          throw Error("The current visitor has changed.");
        t.status = "skipped";
        t.completedAt = new Date().toISOString();
      }, "Visitor marked absent. They must get a new number.");
  };
}
async function act(fn, success) {
  try {
    await update(fn);
    notify(success);
  } catch (e) {
    notify(e.message || "Could not update the queue.");
  }
}
subscribe(render);
render();
