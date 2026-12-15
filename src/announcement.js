const digits = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
];

export function announcementText(ticket) {
  if (
    !ticket ||
    typeof ticket.number !== "string" ||
    typeof ticket.counter !== "string"
  )
    return null;
  const number = ticket.number.match(/^REQ-(\d+)$/i);
  const counter = ticket.counter.match(/^Counter\s+0*([1-6])$/i);
  if (!number || !counter) return null;
  const spokenNumber = [...number[1]]
    .map((digit) => digits[Number(digit)])
    .join(" ");
  return `R E Q ${spokenNumber}, now serving at counter ${counter[1]}.`;
}
