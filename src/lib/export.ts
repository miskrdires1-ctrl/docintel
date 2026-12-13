import ExcelJS from "exceljs";
import type { Document } from "@prisma/client";
import { orderedFieldEntries } from "./constants";
import { parseFields } from "./types";
import { escapeCsvValue } from "./utils";

type DocLike = Pick<
  Document,
  "filename" | "docType" | "status" | "createdAt" | "summary" | "fieldsJson" | "text" | "pages"
>;

export function buildCsv(doc: DocLike, ownerName?: string | null) {
  const fields = parseFields(doc.fieldsJson);
  const entries = orderedFieldEntries(fields);
  const headers = [
    "Filename",
    "Type",
    "Status",
    "Uploaded",
    "Owner",
    "Summary",
    ...entries.map((entry) => entry.label),
    "Extracted text",
  ];
  const values = [
    doc.filename,
    doc.docType ?? "other",
    doc.status,
    doc.createdAt.toISOString(),
    ownerName ?? "",
    doc.summary ?? "",
    ...entries.map((entry) => entry.value),
    doc.text,
  ];
  const headerLine = headers.map(escapeCsvValue).join(",");
  const valueLine = values.map((value) => escapeCsvValue(String(value ?? ""))).join(",");
  return `\uFEFF${headerLine}\r\n${valueLine}\r\n`;
}

function styleHeader(sheet: ExcelJS.Worksheet) {
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: "FF1A4F97" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF5FD" } };
  row.border = { bottom: { style: "thin", color: { argb: "FFCBD5E1" } } };
}

export async function buildXlsx(doc: DocLike, ownerName?: string | null) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "DocIntel";
  workbook.created = new Date();

  const overview = workbook.addWorksheet("Overview");
  overview.columns = [
    { header: "Field", key: "key", width: 24 },
    { header: "Value", key: "value", width: 100 },
  ];
  styleHeader(overview);
  const rows: Array<[string, string]> = [
    ["File", doc.filename],
    ["Document type", doc.docType ?? "other"],
    ["Status", doc.status],
    ["Uploaded", doc.createdAt.toISOString()],
    ["Pages", doc.pages ? String(doc.pages) : ""],
    ["Owner", ownerName ?? ""],
    ["Summary", doc.summary ?? ""],
    ["Exported", new Date().toISOString()],
  ];
  for (const [key, value] of rows) overview.addRow({ key, value });
  overview.getColumn("value").alignment = { wrapText: true, vertical: "top" };

  const fieldsSheet = workbook.addWorksheet("Extracted fields");
  fieldsSheet.columns = [
    { header: "Field", key: "field", width: 28 },
    { header: "Value", key: "value", width: 80 },
  ];
  styleHeader(fieldsSheet);
  const entries = orderedFieldEntries(parseFields(doc.fieldsJson));
  if (entries.length) {
    for (const entry of entries) fieldsSheet.addRow({ field: entry.label, value: entry.value });
  } else {
    fieldsSheet.addRow({ field: "No fields", value: "No structured fields were extracted." });
  }

  const textSheet = workbook.addWorksheet("Extracted text");
  textSheet.columns = [{ header: "Text", key: "line", width: 120 }];
  styleHeader(textSheet);
  const lines = doc.text.split("\n").slice(0, 5000);
  for (const line of lines) textSheet.addRow({ line });

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer as ArrayBuffer);
}
