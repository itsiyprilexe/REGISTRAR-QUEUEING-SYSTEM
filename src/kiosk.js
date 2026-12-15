import "./style.css";
import { joinTicket } from "./ticket-actions.js";
import {
  makeId,
  services,
  getState,
  update,
  subscribe,
  waiting,
  activeCount,
  estimateWait,
  number,
  escape,
  notify,
} from "./store.js";
const app = document.querySelector("#app");
const kioskIcon = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const serviceIcons = [
  kioskIcon('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>'),
  kioskIcon('<path d="M8 4h9l3 3v13H8zM17 4v4h3M5 7H4v13a2 2 0 0 0 2 2h11M11 12h6M11 16h6"/>'),
  kioskIcon('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M9 12l2 2 4-4"/>'),
  kioskIcon('<path d="M4 5h14v11H8l-4 3zM18 9h2v10l-3-3"/>'),
];
let selected = "",
  ticketId = sessionStorage.getItem("registrar-ticket") || "",
  busy = false;
let studentInfoComplete = false;
let studentInfo = { studentNumber: "", email: "" };
function nextVisitor() {
  ticketId = "";
  selected = "";
  studentInfoComplete = false;
  studentInfo = { studentNumber: "", email: "" };
  sessionStorage.removeItem("registrar-ticket");
  render();
}
function render() {
  const state = getState(),
    queue = waiting(state),
    ticket = state.tickets.find((t) => t.id === ticketId);
  const index =
    ticket?.status === "waiting"
      ? queue.findIndex((t) => t.id === ticket.id)
      : -1;
  app.innerHTML = /* HTML */ `<header class="kiosk-topbar"><div class="kiosk-topbar-inner"><div class="staff-brand"><img src="/nwssu-logo.png" alt="NWSSU logo"><div><strong>NWSSU-Office of the University Registrar</strong><span>QUEUE MANAGEMENT</span></div></div></div></header><div class="kiosk-only">
      <div class="kiosk-grid">
        <section class="panel request-panel ${!ticket && !studentInfoComplete ? "student-information-step" : ""}">
          <div class="section-top">
            <div>
              <h2>${ticket ? (ticket.status === "printing" ? "Your queue ticket" : "You’re in the queue.") : studentInfoComplete ? "What can we help you with?" : "Enter your information"}</h2>
              <p>${ticket ? (ticket.status === "printing" ? "Print your ticket or remember your number and continue without printing." : "Keep this number and watch the display.") : studentInfoComplete ? "Choose the transaction you’re here for today." : "Enter your student number and email address to continue."}</p>
            </div>
          </div>
          ${
            ticket
              ? /* HTML */ `<div class="ticket-card">
                    <div class="ticket-label">YOUR QUEUE NUMBER</div>
                    <div class="ticket-number">${escape(ticket.number)}</div>
                    <div class="ticket-service">${escape(ticket.service)}</div>
                    <div class="ticket-service">
                      Issued
                      ${escape(ticket.issueDate || new Date(ticket.createdAt).toLocaleDateString())}
                    </div>
                    <div class="ticket-divider"></div>
                    <div class="ticket-meta">
                      <div>
                        <span>STATUS</span
                        ><strong class="status-text"
                          >${ticket.status === "printing" ? "Awaiting confirmation" : ticket.status === "waiting" ? "Waiting" : ticket.status === "serving" ? `Please proceed to ${escape(ticket.counter || "Counter 01")}` : ticket.status === "served" ? "Served" : "Marked absent"}</strong
                        >
                      </div>
                      <div>
                        <span>PEOPLE AHEAD</span
                        ><strong>${index < 0 ? "—" : index}</strong>
                      </div>
                      <div>
                        <span>ESTIMATED WAIT</span
                        ><strong
                          >${index < 0 ? "—" : `${estimateWait(index, activeCount(state))} min`}</strong
                        >
                      </div>
                    </div>
                  </div>
                  <div class="ticket-actions">
                    <button class="secondary" id="print">Print ticket</button>
                    ${ticket.status === "printing" ? '<button class="secondary" id="skip-print">Continue without printing</button>' : ""}
                  </div>
                  <p class="help-text">
                    ${ticket.status === "serving" ? `Your number has been called. Please proceed to ${escape(ticket.counter || "Counter 01")}.` : ticket.status === "skipped" ? "Your number was marked absent. Please get a new number at the kiosk." : ticket.status === "printing" ? "Remember your queue number if you continue without printing." : "Keep your queue number and watch the public display."}
                  </p>`
              : !studentInfoComplete ? /* HTML */ `<form id="student-info" class="student-info-form">
                  <label for="student-number">Student number</label>
                  <input id="student-number" name="studentNumber" value="${escape(studentInfo.studentNumber)}" autocomplete="off" maxlength="40" required>
                  <label for="student-email">Email address</label>
                  <input id="student-email" name="email" type="email" value="${escape(studentInfo.email)}" placeholder="Email" autocomplete="off" maxlength="254" required>
                  <p class="student-info-note">${state.emailConfigured ? "Email notifications are configured. Please also watch the public display; delivery is not guaranteed." : "Email notifications are not configured yet. Please watch the public display for your queue number."}</p>
                  <button type="submit" class="primary">Continue to service selection</button>
                </form>` : /* HTML */ `<div class="service-grid" role="group" aria-label="Transaction type">
                  ${services.map((s, i) => /* HTML */ `<button
                    class="service ${selected === s ? "selected" : ""}"
                    data-service="${escape(s)}"
                    aria-pressed="${selected === s}"
                  ><span class="kiosk-service-icon">${serviceIcons[i]}</span><span class="kiosk-service-copy"><span class="kiosk-service-category">${["DOCUMENT REQUEST", "DOCUMENT REQUEST", "CLEARANCE", "INFORMATION & SUPPORT"][i]}</span><strong>${["COR", "TOR", "Clearance Processing", "General Inquiry"][i]}</strong><small>${["Certificate of Record", "Transcript of Record", "Process your clearance", "Ask the registrar a question"][i]}</small></span><span class="service-selection">${selected === s ? "Selected" : "↗"}</span></button>`).join("")}
                </div>
                <div class="kiosk-action-bar"><div><strong>${selected ? "Your service is selected" : "Select a service to continue"}</strong><small>Numbers are issued in order of arrival.</small></div><button id="issue" class="primary issue" ${selected ? "" : "disabled"}>Get queue number <span aria-hidden="true">→</span></button></div><button type="button" id="edit-student-info" class="student-edit">Edit information</button>`
          }
        </section>
      </div>
    </div>
    <div id="toast" class="toast" role="status" aria-live="polite"></div>`;
  const studentForm = document.querySelector("#student-info");
  studentForm?.addEventListener("input", () => {
    studentInfo.studentNumber = studentForm.elements.studentNumber.value;
    studentInfo.email = studentForm.elements.email.value;
  });
  studentForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const numberField = studentForm.elements.studentNumber;
    const emailField = studentForm.elements.email;
    studentInfo.studentNumber = numberField.value.trim();
    studentInfo.email = emailField.value.trim();
    numberField.setCustomValidity(studentInfo.studentNumber ? "" : "Enter your student number.");
    emailField.value = studentInfo.email;
    if (!studentForm.reportValidity()) return;
    studentInfoComplete = true;
    render();
  });
  studentForm?.addEventListener("input", (event) => event.target.setCustomValidity?.(""));
  document.querySelector("#edit-student-info")?.addEventListener("click", () => { studentInfoComplete = false; render(); });
  document.querySelectorAll("[data-service]").forEach(
    (b) =>
      (b.onclick = () => {
        selected = b.dataset.service;
        render();
      }),
  );
  document.querySelector("#issue")?.addEventListener("click", async () => {
    if (!selected || busy) return;
    busy = true;
    try {
      let id = await update((s) => {
        let id = makeId();
        if (s.sequenceDate !== s.businessDate) {
          s.next = 1;
          s.sequenceDate = s.businessDate;
        }
        s.tickets.push({
          id,
          number: number(s.next++),
          service: selected,
          studentNumber: studentInfo.studentNumber,
          email: studentInfo.email,
          status: "printing",
          createdAt: new Date().toISOString(),
          issueDate: s.businessDate,
        });
        return id;
      });
      ticketId = id;
      sessionStorage.setItem("registrar-ticket", id);
      render();
    } catch (error) {
      notify(error.message || "Unable to save your ticket. Check the queue server connection.");
    } finally {
      busy = false;
    }
  });
  async function joinQueue(joiningTicketId, printed) {
      if (busy || ticketId !== joiningTicketId) return;
      busy = true;
      try {
        await update((s) => joinTicket(s, joiningTicketId, printed));
        if (ticketId === joiningTicketId) nextVisitor();
      } catch (e) {
        notify(e.message || "Could not join the queue. Please try again.");
      } finally {
        busy = false;
      }
  }
  document.querySelector("#skip-print")?.addEventListener("click", () => joinQueue(ticketId, false));
  document.querySelector("#print")?.addEventListener("click", () => {
    if (busy) return;
    const printedTicketId = ticketId;
    const afterPrint = () => { void joinQueue(printedTicketId, true); };
    window.addEventListener("afterprint", afterPrint, { once: true });
    try {
      window.print();
    } catch {
      window.removeEventListener("afterprint", afterPrint);
      notify("Unable to open the print dialog.");
    }
  });
}
subscribe(render);
render();
