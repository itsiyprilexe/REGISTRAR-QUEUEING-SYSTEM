// Count only people still waiting; visitors already called have left the line.
export function markQueueReminders(previousQueue, nextQueue, enabled) {
  if (!enabled) return [];
  const before = previousQueue.tickets.filter((ticket) => ticket.status === "waiting");
  const waiting = nextQueue.tickets.filter((ticket) => ticket.status === "waiting");
  const reminders = [];
  waiting.forEach((ticket, peopleAhead) => {
    if (!ticket.email || peopleAhead < 1 || peopleAhead > 5) return;
    const sent = Array.isArray(ticket.reminderSentPositions) ? ticket.reminderSentPositions : ticket.reminderSentAt ? [5] : [];
    if (sent.includes(peopleAhead)) return;
    const previousPosition = before.findIndex((item) => item.id === ticket.id);
    const reachedThreshold = previousPosition === -1 || previousPosition > peopleAhead;
    if (!reachedThreshold) return;
    ticket.reminderSentPositions = [...sent, peopleAhead];
    reminders.push({ email: ticket.email, number: ticket.number, peopleAhead, numbersAhead: waiting.slice(0, peopleAhead).map((item) => item.number) });
  });
  return reminders;
}

export function formatQueueReminder(reminder) {
  const person = reminder.peopleAhead === 1 ? "person" : "people";
  return `Registrar queue reminder: Your number is ${reminder.number}. At the time of this update, there ${reminder.peopleAhead === 1 ? "was" : "were"} ${reminder.peopleAhead} ${person} ahead of you: ${reminder.numbersAhead.join(", ")}. Your number may be called soon. Please watch the public display.`;
}

export function formatQueueReceipt(ticket) {
  return `Hello!\n\nThank you for visiting the University Registrar. Your queue number has been added to the waiting line.\n\nTicket number: ${ticket.number}\nService: ${ticket.service}\n\nThis is the same number shown on your queue ticket. Please keep this email and watch the public display for your number and counter. We will send you updates as the queue moves.\n\nThank you for your patience.\nOffice of the University Registrar`;
}

export function completedTransactions(previousQueue, nextQueue) {
  return previousQueue.tickets.filter((previous) =>
    previous.status === "serving" && !nextQueue.tickets.some((ticket) => ticket.id === previous.id),
  ).map(({ email, number }) => ({ email, number }));
}
