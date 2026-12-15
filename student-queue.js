export function hasActiveStudentTicket(tickets, studentNumber) {
  const normalize = (value) => String(value || "").trim().toUpperCase();
  const student = normalize(studentNumber);
  return Boolean(student) && tickets.some((ticket) =>
    ["printing", "waiting", "serving"].includes(ticket.status) && normalize(ticket.studentNumber) === student,
  );
}
