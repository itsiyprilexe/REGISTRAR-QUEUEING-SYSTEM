import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

// The built-in PDF fonts support Latin text. Replace unsupported glyphs so a
// single unusual transaction label cannot prevent the report from downloading.
function safeText(value) {
  return String(value ?? "")
    .replace(/[\u2010-\u2015]/g, "-")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
}
function wrap(value, font, size, width) {
  const words = safeText(value).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const word of words) {
    let part = word;
    while (part && font.widthOfTextAtSize(part, size) > width) {
      let cut = part.length;
      while (
        cut > 1 &&
        font.widthOfTextAtSize(part.slice(0, cut), size) > width
      )
        cut--;
      if (line) {
        lines.push(line);
        line = "";
      }
      lines.push(part.slice(0, cut));
      part = part.slice(cut);
    }
    const combined = line ? `${line} ${part}` : part;
    if (line && font.widthOfTextAtSize(combined, size) > width) {
      lines.push(line);
      line = part;
    } else line = combined;
  }
  if (line) lines.push(line);
  return lines.length ? lines : ["-"];
}
export async function createDailyReport(date, records) {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.11, 0.21, 0.17),
    muted = rgb(0.32, 0.42, 0.36),
    green = rgb(0.1, 0.3, 0.23);
  const cols = [38, 128, 334, 406, 486];
  const widths = [84, 200, 66, 74, 70];
  const size = 9,
    leading = 12,
    pageWidth = 612,
    pageHeight = 792;
  let page, y;
  function text(value, x, top, opts = {}) {
    page.drawText(safeText(value), {
      x,
      y: top,
      font: opts.bold ? bold : regular,
      size: opts.size || size,
      color: opts.color || ink,
    });
  }
  function newPage() {
    page = doc.addPage([pageWidth, pageHeight]);
    y = 748;
    text("REGISTRAR OFFICE", 38, y, { bold: true, size: 10, color: green });
    y -= 25;
    text("Daily transaction report", 38, y, { bold: true, size: 19 });
    y -= 19;
    text(`Report date: ${date}`, 38, y, { size: 10, color: muted });
    y -= 17;
    const served = records.filter((r) => r.outcome === "served").length;
    text(
      `Served: ${served}    Absent: ${records.length - served}    Total: ${records.length}`,
      38,
      y,
      { size: 10 },
    );
    y -= 25;
    page.drawRectangle({
      x: 38,
      y: y - 14,
      width: 536,
      height: 23,
      color: rgb(0.91, 0.95, 0.92),
    });
    ["NUMBER / STUDENT", "TRANSACTION", "COUNTER", "TIME", "OUTCOME"].forEach(
      (v, i) =>
        text(v, cols[i] + 3, y - 6, { bold: true, size: 8, color: green }),
    );
    y -= 27;
  }
  newPage();
  for (const record of records) {
    const completed = record.completedAt
      ? new Date(record.completedAt).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })
      : "-";
    const values = [
      `${record.number || "-"} ${record.issueDate || ""} ${record.studentNumber || "-"} ${record.email || "-"}`,
      record.service || "-",
      record.counter || "-",
      completed,
      record.outcome === "served" ? "Served" : "Absent",
    ];
    const lines = values.map((v, i) => wrap(v, regular, size, widths[i] - 6));
    const rowHeight = Math.max(...lines.map((l) => l.length)) * leading + 11;
    if (y - rowHeight < 54) newPage();
    lines.forEach((column, i) =>
      column.forEach((line, j) =>
        text(line, cols[i] + 3, y - 10 - j * leading),
      ),
    );
    y -= rowHeight;
    page.drawLine({
      start: { x: 38, y },
      end: { x: 574, y },
      thickness: 0.5,
      color: rgb(0.86, 0.89, 0.86),
    });
  }
  const pages = doc.getPages();
  pages.forEach((p, i) =>
    p.drawText(`Page ${i + 1} of ${pages.length}`, {
      x: 500,
      y: 27,
      size: 8,
      font: regular,
      color: muted,
    }),
  );
  return doc.save();
}
export async function downloadDailyReport(date, records) {
  const bytes = await createDailyReport(date, records);
  const url = URL.createObjectURL(
    new Blob([bytes], { type: "application/pdf" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `registrar-report-${date}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
