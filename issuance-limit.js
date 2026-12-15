export const SESSION_LIMIT = 250;
export const DAILY_LIMIT = 500;

export function localDateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function getIssuanceState(queue, date = new Date()) {
  const day = localDateKey(date);
  const period = date.getHours() < 12 ? "AM" : "PM";
  const nextNumber = queue.sequenceDate === day ? queue.next : 1;
  let counts;
  if (queue.quotaDate === day && Number.isSafeInteger(queue.quotaCounts?.AM) && Number.isSafeInteger(queue.quotaCounts?.PM)) {
    counts = { AM: queue.quotaCounts.AM, PM: queue.quotaCounts.PM };
  } else {
    counts = { AM: 0, PM: 0 };
    const seen = new Set();
    for (const ticket of [...(queue.tickets || []), ...(queue.history || [])]) {
      const timestamp = ticket.createdAt || ticket.issuedAt;
      const issued = timestamp ? new Date(timestamp) : null;
      const id = ticket.id || ticket.ticketId;
      if (!id || seen.has(id) || !issued || Number.isNaN(issued.getTime()) || localDateKey(issued) !== day) continue;
      seen.add(id);
      counts[issued.getHours() < 12 ? "AM" : "PM"]++;
    }
    // Old cleared records cannot be classified; count them against the current period.
    const missing = Math.max(0, nextNumber - 1 - counts.AM - counts.PM);
    counts[period] += missing;
  }
  return { day, period, counts, nextNumber, remaining: Math.max(0, Math.min(SESSION_LIMIT - counts[period], DAILY_LIMIT - nextNumber + 1)) };
}
