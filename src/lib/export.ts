import ExcelJS from "exceljs";
import type { Document } from "@prisma/client";
import { FIELD_LABELS, FIELD_ORDER, orderedFieldEntries } from "./constants";
import { parseFields, parseFieldsMeta, parseIssues, parseLineItems } from "./types";
import { escapeCsvValue } from "./utils";

export type DocLike = Pick<
  Document,
  | "filename"
  | "docType"
  | "status"
  | "createdAt"
  | "summary"
  | "fieldsJson"
  | "fieldsMetaJson"
  | "lineItemsJson"
  | "issuesJson"
  | "reviewStatus"
  | "text"
  | "pages"
>;

export interface ExportEntry {
  doc: DocLike;
  ownerName?: string | null;
}

function exportColumnKeys(entries: ExportEntry[]) {
  const keys = new Set<string>();
  for (const entry of entries) {
    for (const key of Object.keys(parseFields(entry.doc.fieldsJson))) keys.add(key);
  }
  const known = FIELD_ORDER.filter((key) => keys.has(key));
  const extra = [...keys].filter((key) => !FIELD_ORDER.includes(key));
  return [...known, ...extra];
}

function labelFor(key: string) {
  return FIELD_LABELS[key] ?? key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase());
}

export function buildCsv(doc: DocLike, ownerName?: string | null) {
  const fields = parseFields(doc.fieldsJson);
  const entries = orderedFieldEntries(fields);
  const headers = [
    "Filename",
    "Type",
    "Status",
    "Review",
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
    doc.reviewStatus,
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

export function buildMultiCsv(entries: ExportEntry[]) {
  const columns = exportColumnKeys(entries);
  const headers = [
    "Filename",
    "Type",
    "Status",
    "Review",
    "Uploaded",
    "Owner",
    "Summary",
    ...columns.map(labelFor),
  ];
  const lines = [headers.map(escapeCsvValue).join(",")];
  for (const { doc, ownerName } of entries) {
    const fields = parseFields(doc.fieldsJson);
    const values = [
      doc.filename,
      doc.docType ?? "other",
      doc.status,
      doc.reviewStatus,
      doc.createdAt.toISOString(),
      ownerName ?? "",
      doc.summary ?? "",
      ...columns.map((key) => fields[key] ?? ""),
    ];
    lines.push(values.map((value) => escapeCsvValue(String(value ?? ""))).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

export function buildJson(doc: DocLike, ownerName?: string | null) {
  return {
    filename: doc.filename,
    docType: doc.docType ?? "other",
    status: doc.status,
    reviewStatus: doc.reviewStatus,
    uploadedAt: doc.createdAt.toISOString(),
    pages: doc.pages,
    owner: ownerName ?? null,
    summary: doc.summary ?? null,
    fields: parseFields(doc.fieldsJson),
    fieldMeta: parseFieldsMeta(doc.fieldsMetaJson),
    lineItems: parseLineItems(doc.lineItemsJson),
    issues: parseIssues(doc.issuesJson),
    text: doc.text,
  };
}

function styleHeader(sheet: ExcelJS.Worksheet) {
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: "FF1A4F97" } };
  row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF5FD" } };
  row.border = { bottom: { style: "thin", color: { argb: "FFCBD5E1" } } };
}

export async function buildXlsx(entries: ExportEntry[], options: { includeText?: boolean } = {}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "DocIntel";
  workbook.created = new Date();

  const columns = exportColumnKeys(entries);
  const docsSheet = workbook.addWorksheet("Documents");
  docsSheet.columns = [
    { header: "Filename", key: "filename", width: 34 },
    { header: "Type", key: "docType", width: 12 },
    { header: "Status", key: "status", width: 12 },
    { header: "Review", key: "review", width: 14 },
    { header: "Uploaded", key: "uploaded", width: 22 },
    { header: "Pages", key: "pages", width: 8 },
    { header: "Owner", key: "owner", width: 20 },
    { header: "Summary", key: "summary", width: 60 },
    ...columns.map((key) => ({ header: labelFor(key), key: `field:${key}`, width: 24 })),
  ];
  styleHeader(docsSheet);
  for (const { doc, ownerName } of entries) {
    const fields = parseFields(doc.fieldsJson);
    const row: Record<string, string | number> = {
      filename: doc.filename,
      docType: doc.docType ?? "other",
      status: doc.status,
      review: doc.reviewStatus,
      uploaded: doc.createdAt.toISOString(),
      pages: doc.pages ?? "",
      owner: ownerName ?? "",
      summary: doc.summary ?? "",
    };
    for (const key of columns) row[`field:${key}`] = fields[key] ?? "";
    docsSheet.addRow(row);
  }
  docsSheet.getColumn("summary").alignment = { wrapText: true, vertical: "top" };

  const lineSheet = workbook.addWorksheet("Line items");
  lineSheet.columns = [
    { header: "Document", key: "document", width: 34 },
    { header: "Description", key: "description", width: 50 },
    { header: "Quantity", key: "quantity", width: 12 },
    { header: "Unit price", key: "unitPrice", width: 14 },
    { header: "Amount", key: "amount", width: 14 },
  ];
  styleHeader(lineSheet);
  let lineItemCount = 0;
  for (const { doc } of entries) {
    for (const item of parseLineItems(doc.lineItemsJson)) {
      lineItemCount += 1;
      lineSheet.addRow({
        document: doc.filename,
        description: item.description,
        quantity: item.quantity ?? "",
        unitPrice: item.unitPrice ?? "",
        amount: item.amount ?? "",
      });
    }
  }
  if (!lineItemCount) {
    lineSheet.addRow({ document: "", description: "No line items were extracted.", quantity: "", unitPrice: "", amount: "" });
  }

  const fieldsSheet = workbook.addWorksheet("Extracted fields");
  fieldsSheet.columns = [
    { header: "Document", key: "document", width: 34 },
    { header: "Field", key: "field", width: 26 },
    { header: "Value", key: "value", width: 60 },
    { header: "Confidence", key: "confidence", width: 12 },
    { header: "Source", key: "source", width: 10 },
    { header: "Verified", key: "verified", width: 10 },
  ];
  styleHeader(fieldsSheet);
  let fieldCount = 0;
  for (const { doc } of entries) {
    const fields = parseFields(doc.fieldsJson);
    const meta = parseFieldsMeta(doc.fieldsMetaJson);
    for (const field of orderedFieldEntries(fields)) {
      fieldCount += 1;
      const info = meta[field.key];
      fieldsSheet.addRow({
        document: doc.filename,
        field: field.label,
        value: field.value,
        confidence: info ? `${Math.round(info.confidence * 100)}%` : "",
        source: info?.source ?? "",
        verified: info?.verified ? "yes" : "no",
      });
    }
  }
  if (!fieldCount) {
    fieldsSheet.addRow({ document: "", field: "No fields", value: "No structured fields were extracted.", confidence: "", source: "", verified: "" });
  }
  fieldsSheet.getColumn("value").alignment = { wrapText: true, vertical: "top" };

  if (options.includeText !== false) {
    const textSheet = workbook.addWorksheet("Extracted text");
    textSheet.columns = [
      { header: "Document", key: "document", width: 30 },
      { header: "Text", key: "line", width: 120 },
    ];
    styleHeader(textSheet);
    for (const { doc } of entries) {
      for (const line of doc.text.split("\n").slice(0, 5000)) {
        textSheet.addRow({ document: doc.filename, line });
      }
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer as ArrayBuffer);
}
