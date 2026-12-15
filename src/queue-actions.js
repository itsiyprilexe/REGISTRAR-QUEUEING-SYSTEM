/** Call the oldest waiting ticket at a counter, optionally marking its current visitor absent. */
export function callNextTicket(
  state,
  counter,
  expectedCurrentId,
  announcementId,
  now,
) {
  if (!counter) throw Error("Select a counter first.");
  const active = state.tickets.find(
    (t) => t.status === "serving" && (t.counter || "Counter 01") === counter,
  );
  if ((active?.id || null) !== (expectedCurrentId || null)) {
    throw Error(
      "The current visitor has changed. Please check the counter and try again.",
    );
  }
  const next = state.tickets.find((t) => t.status === "waiting");
  if (!next) throw Error("No tickets are waiting.");
  if (active) {
    active.status = "skipped";
    active.completedAt = now;
  }
  next.status = "serving";
  next.counter = counter;
  next.calledAt = now;
  state.announcement = { id: announcementId, ticketId: next.id, at: now };
}

/** Repeat a counter's current announcement without changing its queue position. */
export function recallTicket(
  state,
  counter,
  expectedCurrentId,
  announcementId,
  now,
) {
  const active = state.tickets.find(
    (t) => t.status === "serving" && (t.counter || "Counter 01") === counter,
  );
  if (!active || active.id !== expectedCurrentId)
    throw Error("The current visitor has changed.");
  state.announcement = { id: announcementId, ticketId: active.id, at: now };
}
