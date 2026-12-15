import { FIELD_LABELS } from "./constants";
import type { DocIssue, FieldMeta, LineItem } from "./types";

const CURRENCY_RE =
  /^(USD|EUR|GBP|CAD|AUD|NZD|JPY|CNY|INR|CHF|SEK|NOK|DKK|AED|SAR|KES|NGN|ZAR|GHS|ETB|EGP|BRL|MXN|SGD|HKD)$/i;

export function parseMoney(value: string | number | null | undefined): number | null {
  if (value == null) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  const match = value.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
}

export function parseDateValue(value: string | null | undefined): Date | null {
  if (!value) return null;
  const cleaned = value.replace(/(\d)(st|nd|rd|th)\b/gi, "$1").trim();
  const time = Date.parse(cleaned);
  if (Number.isNaN(time)) return null;
  const date = new Date(time);
  const year = date.getUTCFullYear();
  if (year < 1990 || year > 2100) return null;
  return date;
}

function within(a: Date, b: Date, days: number) {
  return Math.abs(a.getTime() - b.getTime()) <= days * 24 * 60 * 60 * 1000;
}

export interface ValidateInput {
  docType: string | null;
  fields: Record<string, string>;
  fieldMeta: Record<string, FieldMeta>;
  lineItems: LineItem[];
  extraIssues?: DocIssue[];
}

export function validateDocument(input: ValidateInput): DocIssue[] {
  const issues: DocIssue[] = [...(input.extraIssues ?? [])];
  const { fields, fieldMeta, lineItems, docType } = input;

  const total = parseMoney(fields.total);
  const subtotal = parseMoney(fields.subtotal);
  const tax = parseMoney(fields.tax);
  if (total != null && subtotal != null && tax != null) {
    if (Math.abs(subtotal + tax - total) > 0.015) {
      issues.push({
        code: "total_mismatch",
        severity: "error",
        message: `Subtotal (${subtotal.toFixed(2)}) + tax (${tax.toFixed(2)}) does not equal the total (${total.toFixed(2)}).`,
      });
    }
  }

  if (lineItems.length && total != null) {
    const sum = lineItems.reduce((acc, item) => acc + (item.amount ?? 0), 0);
    if (sum > 0 && Math.abs(sum - total) > 0.02) {
      issues.push({
        code: "line_items_mismatch",
        severity: "warning",
        message: `Line items add up to ${sum.toFixed(2)}, which differs from the total (${total.toFixed(2)}).`,
      });
    }
  }

  const date = parseDateValue(fields.date);
  const dueDate = parseDateValue(fields.dueDate);
  if (fields.date && !date) {
    issues.push({ code: "invalid_date", severity: "error", message: `Document date "${fields.date}" could not be parsed.` });
  }
  if (fields.dueDate && !dueDate) {
    issues.push({ code: "invalid_date", severity: "error", message: `Due date "${fields.dueDate}" could not be parsed.` });
  }
  if (date && dueDate && dueDate.getTime() < date.getTime() && !within(date, dueDate, 0)) {
    issues.push({ code: "due_before_date", severity: "error", message: "The due date is earlier than the document date." });
  }
  if (fields.effectiveDate && !parseDateValue(fields.effectiveDate)) {
    issues.push({
      code: "invalid_date",
      severity: "error",
      message: `Effective date "${fields.effectiveDate}" could not be parsed.`,
    });
  }

  if (fields.currency && !CURRENCY_RE.test(fields.currency.trim())) {
    issues.push({
      code: "invalid_currency",
      severity: "error",
      message: `Currency "${fields.currency}" is not a recognized ISO 4217 code.`,
    });
  }

  if (docType === "invoice" || docType === "receipt") {
    if (total != null && total < 0) {
      issues.push({ code: "negative_total", severity: "error", message: "The total is negative." });
    }
  }

  for (const key of Object.keys(fields)) {
    const meta = fieldMeta[key];
    if (!meta || meta.verified) continue;
    if (meta.confidence < 0.65) {
      issues.push({
        code: "low_confidence",
        severity: "warning",
        message: `"${FIELD_LABELS[key] ?? key}" was extracted with low confidence (${Math.round(meta.confidence * 100)}%). Verify it.`,
      });
    }
  }

  return issues;
}

export function computeReviewStatus(issues: DocIssue[]): "approved" | "needs_review" {
  return issues.some((issue) => issue.severity === "error" || issue.code === "low_confidence")
    ? "needs_review"
    : "approved";
}
