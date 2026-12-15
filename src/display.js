import "./style.css";
import { getState, subscribe, escape, counters, serving } from "./store.js";
import { announcementText } from "./announcement.js";
import { selectVoice } from "./voice.js";
const app = document.querySelector("#app");
let lastAnnouncement = null;
let soundEnabled = false;
let voiceMode = "initializing";
const isLocalDisplay = ["localhost", "127.0.0.1", "[::1]"].includes(
  window.location.hostname,
);
let voiceBlocked = false;
let voiceStatus = "";
let speechGeneration = 0;
const voiceAvailable =
  "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
function render() {
  const state = getState(),
    announcement = state.announcement?.id || "";
  if (state.revision >= 0) {
    const desiredMode =
      state.hostVoiceAvailable && isLocalDisplay
        ? "host"
        : voiceAvailable
          ? "browser"
          : "unavailable";
    if (desiredMode !== voiceMode) {
      voiceMode = desiredMode;
      voiceBlocked = false;
      if (desiredMode === "host") {
        soundEnabled = false;
        speechGeneration++;
        window.speechSynthesis?.cancel();
        setVoiceStatus("");
      } else if (desiredMode === "browser") {
        soundEnabled = true;
        speak("Voice announcements ready.");
      } else {
        soundEnabled = false;
        setVoiceStatus("Voice announcements are unavailable on this device.");
      }
    }
    if (
      lastAnnouncement !== null &&
      announcement &&
      announcement !== lastAnnouncement
    ) {
      flash();
      if (soundEnabled) {
        const calledTicket = state.tickets.find(
          (ticket) =>
            ticket.id === state.announcement?.ticketId &&
            ticket.status === "serving",
        );
        const message = announcementText(calledTicket);
        if (message) speak(message);
      }
    }
    lastAnnouncement = announcement;
  }
  app.innerHTML = /* HTML */ `<div class="display-page">
      <main class="display-content">
        <div class="display-heading">
          <div class="display-date">
            ${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
          </div>
        </div>
        <p
          class="voice-status"
          id="voice-status"
          role="status"
          ${voiceStatus ? "" : "hidden"}
        >
          ${escape(voiceStatus)}
        </p>
        <section class="display-counters" aria-label="Now serving at each counter" aria-live="polite">
          ${counters.map((counter) => {
            const ticket = serving(state, counter);
            const latest = ticket && ticket.id === state.announcement?.ticketId;
            return /* HTML */ `<article class="public-counter ${ticket ? "is-serving" : "is-idle"} ${latest ? "latest" : ""}">
              <div class="public-counter-top"><span>${escape(counter)}</span>${latest ? '<span class="public-latest">LATEST CALL</span>' : ""}</div>
              <span class="public-counter-label">NOW SERVING</span>
              <strong class="public-counter-number">${ticket ? escape(ticket.number) : "—"}</strong>
              <span class="public-counter-message">${ticket ? "Please proceed to this counter" : "Waiting for the next visitor"}</span>
            </article>`;
          }).join("")}
        </section>
      </main>
    </div>
    <div id="flash" class="flash" aria-hidden="true"></div>`;
}

function setVoiceStatus(message) {
  voiceStatus = message;
  const status = document.querySelector("#voice-status");
  if (status) {
    status.textContent = message;
    status.hidden = !message;
  }
}
function speak(message) {
  try {
    const generation = ++speechGeneration;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = "en-US";
    utterance.rate = 0.9;
    const { voice, maleVoiceFound } = selectVoice(
      window.speechSynthesis.getVoices(),
    );
    if (voice) utterance.voice = voice;
    // Voice metadata does not reliably specify gender. Lower pitch helps when
    // the device has no recognized male English voice installed.
    utterance.pitch = maleVoiceFound ? 1 : 0.75;
    utterance.onstart = () => {
      if (generation === speechGeneration) {
        voiceBlocked = false;
        setVoiceStatus("");
      }
    };
    utterance.onend = () => {
      if (generation === speechGeneration && soundEnabled) setVoiceStatus("");
    };
    utterance.onerror = (event) => {
      if (
        generation !== speechGeneration ||
        event.error === "interrupted" ||
        event.error === "canceled"
      )
        return;
      if (event.error === "not-allowed") {
        voiceBlocked = true;
        setVoiceStatus("");
      } else {
        setVoiceStatus(
          "Voice playback failed. Check the display device volume and browser voice settings.",
        );
      }
    };
    window.speechSynthesis.resume();
    window.speechSynthesis.speak(utterance);
  } catch {
    setVoiceStatus(
      "Voice playback failed. Check the device volume and browser voice settings.",
    );
  }
}
function flash() {
  document.body.classList.remove("announcing");
  void document.body.offsetWidth;
  document.body.classList.add("announcing");
  setTimeout(() => document.body.classList.remove("announcing"), 1800);
}
function enableVoiceFromGesture() {
  if (voiceMode !== "browser" || !voiceBlocked || !voiceAvailable) return;
  voiceBlocked = false;
  soundEnabled = true;
  setVoiceStatus("");
  // This must execute inside the user's gesture for browsers that block autoplay.
  const state = getState();
  const ticket = state.tickets.find(
    (t) => t.id === state.announcement?.ticketId && t.status === "serving",
  );
  speak(announcementText(ticket) || "Voice announcements enabled.");
}
document.addEventListener("click", enableVoiceFromGesture);
document.addEventListener("keydown", enableVoiceFromGesture);
subscribe(render);
render();
