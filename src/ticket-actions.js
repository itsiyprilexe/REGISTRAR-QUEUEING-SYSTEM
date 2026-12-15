export function joinTicket(state, ticketId, printed, now = new Date().toISOString()) {
  const ticket = state.tickets.find((item) => item.id === ticketId);
  if (!ticket) throw Error("Ticket not found.");
  if (ticket.status === "printing") {
    ticket.status = "waiting";
    if (printed) ticket.printedAt = now;
  } else if (ticket.status !== "waiting") {
    throw Error("Ticket status has changed.");
  }
}
