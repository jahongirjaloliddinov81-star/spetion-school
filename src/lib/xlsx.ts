import "server-only";
import ExcelJS from "exceljs";

/** Builds a simple, styled .xlsx with one sheet. */
export async function workbook(sheet: string, header: string[], rows: (string | number | null)[][], title?: string) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Spetion Private School";
  const ws = wb.addWorksheet(sheet.slice(0, 31));
  let r = 1;
  if (title) { ws.getCell("A1").value = title; ws.getCell("A1").font = { bold: true, size: 14 }; r = 3; }
  ws.getRow(r).values = header;
  ws.getRow(r).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws.getRow(r).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC8102E" } };
  rows.forEach((row, i) => { ws.getRow(r + 1 + i).values = row.map((v) => (v === null ? "" : v)); });
  ws.columns.forEach((c, i) => { c.width = Math.min(40, Math.max(10, ...[header[i] ?? "", ...rows.map((x) => String(x[i] ?? ""))].map((s) => s.length + 2))); });
  ws.views = [{ state: "frozen", ySplit: r, xSplit: 1 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}
export function xlsxResponse(buf: Buffer, name: string) {
  return new Response(new Uint8Array(buf), { headers: {
    "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "content-disposition": `attachment; filename="${name.replace(/[^\w.\-]+/g, "_")}.xlsx"`, "cache-control": "no-store",
  } });
}
