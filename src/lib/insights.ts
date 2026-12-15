import type { User } from "@prisma/client";
import { prisma } from "./db";
import { seesAllDocuments } from "./auth";
import { parseFields } from "./types";
import { parseDateValue, parseMoney } from "./validation";

export interface InsightBreakdownRow {
  label: string;
  amount: number;
  count: number;
  documentId?: string;
}

export interface InsightResult {
  answer: string;
  provider: "insights";
  documentIds: string[];
  documents: { id: string; filename: string }[];
  breakdown: InsightBreakdownRow[];
}

interface InsightDoc {
  id: string;
  filename: string;
  docType: string;
  fields: Record<string, string>;
  vendor: string;
  total: number | null;
  currency: string;
  date: Date;
}

const MONTH_NAMES = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const SYMBOL_CURRENCY: Record<string, string> = {
  "$": "USD",
  "€": "EUR",
  "£": "GBP",
  "¥": "JPY",
  "₹": "INR",
};

const TYPE_PATTERNS: Array<[string, RegExp]> = [
  ["invoice", /\b(invoices?|bills?)\b/i],
  ["receipt", /\breceipts?\b/i],
  ["contract", /\b(contracts?|agreements?)\b/i],
  ["statement", /\bstatements?\b/i],
  ["report", /\breports?\b/i],
];

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function detectCurrency(fields: Record<string, string>) {
  const code = (fields.currency ?? "").trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(code)) return code;
  const raw = fields.total ?? "";
  for (const [symbol, currency] of Object.entries(SYMBOL_CURRENCY)) {
    if (raw.includes(symbol)) return currency;
  }
  return "USD";
}

function dominantCurrency(docs: InsightDoc[]) {
  const counts = new Map<string, number>();
  let best = "USD";
  let bestCount = 0;
  for (const doc of docs) {
    const count = (counts.get(doc.currency) ?? 0) + 1;
    counts.set(doc.currency, count);
    if (count > bestCount) {
      best = doc.currency;
      bestCount = count;
    }
  }
  return best;
}

function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function formatDateShort(date: Date) {
  return `${MONTH_SHORT[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

function plural(count: number, singular: string, pluralWord = `${singular}s`) {
  return `${count} ${count === 1 ? singular : pluralWord}`;
}

interface Period {
  label: string;
  matches: (date: Date) => boolean;
}

function detectPeriod(question: string): Period | null {
  const q = question.toLowerCase();
  const now = new Date();

  const q1 = q.match(/\bq([1-4])\s*[-/]?\s*(20\d{2})\b/);
  const q2 = q.match(/\b(20\d{2})\s*[-/]?\s*q([1-4])\b/);
  let quarter: number | null = null;
  let quarterYear: number | null = null;
  if (q1) {
    quarter = Number(q1[1]);
    quarterYear = Number(q1[2]);
  } else if (q2) {
    quarterYear = Number(q2[1]);
    quarter = Number(q2[2]);
  }
  if (quarter != null) {
    const year = quarterYear ?? now.getFullYear();
    const startMonth = (quarter - 1) * 3;
    return {
      label: `Q${quarter} ${year}`,
      matches: (date) => date.getFullYear() === year && date.getMonth() >= startMonth && date.getMonth() < startMonth + 3,
    };
  }

  for (let index = 0; index < MONTH_NAMES.length; index++) {
    const month = MONTH_NAMES[index];
    const monthYear = q.match(new RegExp(`\\b${month}\\s+(20\\d{2})\\b`));
    const yearMonth = q.match(new RegExp(`\\b(20\\d{2})\\s+${month}\\b`));
    if (monthYear || yearMonth) {
      const year = Number((monthYear ?? yearMonth)![1]);
      return {
        label: `${MONTH_SHORT[index]} ${year}`,
        matches: (date) => date.getFullYear() === year && date.getMonth() === index,
      };
    }
  }

  if (/\bthis month\b/.test(q)) {
    const year = now.getFullYear();
    const month = now.getMonth();
    return {
      label: `${MONTH_SHORT[month]} ${year}`,
      matches: (date) => date.getFullYear() === year && date.getMonth() === month,
    };
  }
  if (/\blast month\b/.test(q)) {
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const year = prev.getFullYear();
    const month = prev.getMonth();
    return {
      label: `${MONTH_SHORT[month]} ${year}`,
      matches: (date) => date.getFullYear() === year && date.getMonth() === month,
    };
  }
  if (/\blast year\b/.test(q)) {
    const year = now.getFullYear() - 1;
    return { label: String(year), matches: (date) => date.getFullYear() === year };
  }
  if (/\bthis year\b/.test(q)) {
    const year = now.getFullYear();
    return { label: String(year), matches: (date) => date.getFullYear() === year };
  }

  for (let index = 0; index < MONTH_NAMES.length; index++) {
    const month = MONTH_NAMES[index];
    if (new RegExp(`\\b${month}\\b`).test(q)) {
      const year = q.match(/\b(20\d{2})\b/);
      const targetYear = year ? Number(year[1]) : now.getFullYear();
      return {
        label: `${MONTH_SHORT[index]} ${targetYear}`,
        matches: (date) => date.getFullYear() === targetYear && date.getMonth() === index,
      };
    }
  }

  const days = q.match(/\b(?:last|past)\s+(\d{1,3})\s+days?\b/);
  if (days) {
    const count = Math.min(Number(days[1]), 3650);
    const cutoff = new Date(now.getTime() - count * 24 * 60 * 60 * 1000);
    return { label: `the last ${count} days`, matches: (date) => date.getTime() >= cutoff.getTime() };
  }

  const yearMatch = q.match(/\b(20\d{2})\b/);
  if (yearMatch) {
    const year = Number(yearMatch[1]);
    return { label: String(year), matches: (date) => date.getFullYear() === year };
  }
  return null;
}

function detectVendor(question: string, docs: InsightDoc[]) {
  const q = question.toLowerCase();
  const vendors = new Map<string, string>();
  for (const doc of docs) {
    if (!doc.vendor) continue;
    const key = doc.vendor.toLowerCase();
    if (!vendors.has(key)) vendors.set(key, doc.vendor);
  }
  let best: string | null = null;
  for (const [key, canonical] of vendors) {
    let hit = key.length >= 3 && q.includes(key);
    if (!hit) {
      const words = key.split(/\s+/).filter((word) => word.length >= 4);
      hit = words.some((word) => new RegExp(`\\b${escapeRegExp(word)}\\b`).test(q));
    }
    if (hit && (!best || canonical.length > best.length)) best = canonical;
  }
  return best;
}

function detectDocType(question: string) {
  for (const [type, pattern] of TYPE_PATTERNS) {
    if (pattern.test(question)) return type;
  }
  return null;
}

export async function askInsights(rawQuestion: string, user: User): Promise<InsightResult> {
  const question = rawQuestion.trim();
  const scope = seesAllDocuments(user) ? {} : { ownerId: user.id };

  const rows = await prisma.document.findMany({
    where: { ...scope, status: "ready" },
    orderBy: { createdAt: "desc" },
    take: 500,
    select: { id: true, filename: true, docType: true, fieldsJson: true, createdAt: true },
  });

  const docs: InsightDoc[] = rows.map((row) => {
    const fields = parseFields(row.fieldsJson);
    return {
      id: row.id,
      filename: row.filename,
      docType: row.docType ?? "other",
      fields,
      vendor: (fields.vendor ?? "").trim(),
      total: parseMoney(fields.total),
      currency: detectCurrency(fields),
      date: parseDateValue(fields.date) ?? row.createdAt,
    };
  });

  if (!docs.length) {
    return {
      answer:
        "There are no ready documents to analyze yet. Upload and process a few invoices or receipts, then ask again.",
      provider: "insights",
      documentIds: [],
      documents: [],
      breakdown: [],
    };
  }

  const period = detectPeriod(question);
  const vendor = detectVendor(question, docs);
  const docType = detectDocType(question);
  const q = question.toLowerCase();

  const filterNotes: string[] = [];
  if (vendor) filterNotes.push(`vendor “${vendor}”`);
  if (docType) filterNotes.push(`type ${docType}`);
  if (period) filterNotes.push(period.label);
  const scopeNote = filterNotes.length ? ` for ${filterNotes.join(", ")}` : "";

  const scoped = docs.filter((doc) => {
    if (vendor && doc.vendor.toLowerCase() !== vendor.toLowerCase()) return false;
    if (docType && doc.docType !== docType) return false;
    if (period && !period.matches(doc.date)) return false;
    return true;
  });

  const evidenceOf = (list: InsightDoc[], limit = 6) =>
    list.slice(0, limit).map((doc) => ({ id: doc.id, filename: doc.filename }));

  if (/duplicate/.test(q)) {
    const scopeWhere = seesAllDocuments(user) ? {} : { ownerId: user.id };
    const dupes = await prisma.document.findMany({
      where: { ...scopeWhere, status: "ready", duplicateOfId: { not: null } },
      select: { id: true, filename: true },
      take: 20,
    });
    const answer = dupes.length
      ? `There ${dupes.length === 1 ? "is" : "are"} ${plural(dupes.length, "possible duplicate document")}: ${dupes
          .map((doc) => doc.filename)
          .join(", ")}. Open each one to compare it with the original before deleting.`
      : "No duplicate documents have been flagged.";
    return {
      answer,
      provider: "insights",
      documentIds: dupes.map((doc) => doc.id),
      documents: dupes,
      breakdown: [],
    };
  }

  if (/\b(overdue|due soon|past due|due dates?|coming due|upcoming due|unpaid)\b/.test(q)) {
    const wantsOverdue = /\b(overdue|past due|unpaid)\b/.test(q);
    const wantsSoon = /\b(due soon|coming due|upcoming due)\b/.test(q);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const horizon = today + 30 * 24 * 60 * 60 * 1000;
    const dated = docs
      .filter((doc) => (!docType || doc.docType === docType) && doc.fields.dueDate)
      .map((doc) => ({ doc, due: parseDateValue(doc.fields.dueDate) }))
      .filter((entry): entry is { doc: InsightDoc; due: Date } => entry.due !== null && entry.doc.total != null);

    const overdue = dated
      .filter((entry) => entry.due.getTime() < today)
      .sort((a, b) => a.due.getTime() - b.due.getTime());
    const soon = dated
      .filter((entry) => entry.due.getTime() >= today && entry.due.getTime() <= horizon)
      .sort((a, b) => a.due.getTime() - b.due.getTime());

    const chosenOverdue = wantsOverdue || !wantsSoon;
    const chosenSoon = wantsSoon || !wantsOverdue;
    const lines: string[] = [];
    const breakdown: InsightBreakdownRow[] = [];
    const evidence: InsightDoc[] = [];

    if (chosenOverdue) {
      const currency = dominantCurrency(overdue.map((entry) => entry.doc));
      const sum = overdue.reduce((acc, entry) => acc + (entry.doc.total ?? 0), 0);
      lines.push(
        overdue.length
          ? `Overdue: ${plural(overdue.length, "document")} totaling ${formatMoney(sum, currency)}.`
          : "Overdue: nothing is past its due date."
      );
      for (const entry of overdue.slice(0, 6)) {
        const late = Math.max(1, Math.round((today - entry.due.getTime()) / (24 * 60 * 60 * 1000)));
        lines.push(
          `• ${entry.doc.vendor || entry.doc.filename} — ${formatMoney(entry.doc.total ?? 0, entry.doc.currency)}, due ${formatDateShort(entry.due)} (${plural(late, "day")} late)`
        );
        evidence.push(entry.doc);
        breakdown.push({
          label: `${entry.doc.vendor || entry.doc.filename} · due ${formatDateShort(entry.due)}`,
          amount: entry.doc.total ?? 0,
          count: 1,
          documentId: entry.doc.id,
        });
      }
    }
    if (chosenSoon) {
      const currency = dominantCurrency(soon.map((entry) => entry.doc));
      const sum = soon.reduce((acc, entry) => acc + (entry.doc.total ?? 0), 0);
      lines.push(
        soon.length
          ? `Due in the next 30 days: ${plural(soon.length, "document")} totaling ${formatMoney(sum, currency)}.`
          : "Due in the next 30 days: nothing is coming due."
      );
      for (const entry of soon.slice(0, 6)) {
        const away = Math.round((entry.due.getTime() - today) / (24 * 60 * 60 * 1000));
        lines.push(
          `• ${entry.doc.vendor || entry.doc.filename} — ${formatMoney(entry.doc.total ?? 0, entry.doc.currency)}, due ${formatDateShort(entry.due)} (${away === 0 ? "today" : plural(away, "day") + " away"})`
        );
        evidence.push(entry.doc);
        breakdown.push({
          label: `${entry.doc.vendor || entry.doc.filename} · due ${formatDateShort(entry.due)}`,
          amount: entry.doc.total ?? 0,
          count: 1,
          documentId: entry.doc.id,
        });
      }
    }
    return {
      answer: `${lines.join("\n")}\n\nBased on due dates extracted from ${plural(dated.length, "ready document")}${docType ? ` (${docType})` : ""}.`,
      provider: "insights",
      documentIds: evidence.map((doc) => doc.id),
      documents: evidenceOf(evidence),
      breakdown: breakdown.slice(0, 12),
    };
  }

  const withTotal = scoped.filter(
    (doc): doc is InsightDoc & { total: number } => doc.total != null
  );
  const currency = dominantCurrency(withTotal.length ? withTotal : scoped);

  const wantsCount = /\b(how many|number of|count)\b/.test(q);
  const wantsAverage = /\b(average|avg|mean)\b/.test(q);
  const wantsMax = /\b(largest|biggest|highest|most expensive|max|top)\b/.test(q) && !/top vendors?/.test(q);
  const wantsMin = /\b(smallest|lowest|cheapest|least expensive|min)\b/.test(q);
  const wantsByVendor = /\b(by vendor|per vendor|top vendors?|which vendors?|vendors?|suppliers?)\b/.test(q);
  const wantsByMonth = /\b(by month|per month|monthly|each month|month by month|over time)\b/.test(q);

  if (wantsByVendor && !wantsMax) {
    if (!withTotal.length) {
      return {
        answer: `No documents with a parsed total were found${scopeNote}.`,
        provider: "insights",
        documentIds: [],
        documents: [],
        breakdown: [],
      };
    }
    const groups = new Map<string, { amount: number; count: number }>();
    for (const doc of withTotal) {
      const key = doc.vendor || "Unspecified";
      const entry = groups.get(key) ?? { amount: 0, count: 0 };
      entry.amount += doc.total;
      entry.count += 1;
      groups.set(key, entry);
    }
    const ranked = Array.from(groups.entries())
      .map(([label, value]) => ({ label, ...value }))
      .sort((a, b) => b.amount - a.amount);
    const total = ranked.reduce((acc, row) => acc + row.amount, 0);
    const lines = [
      `Spend by vendor${scopeNote}: ${formatMoney(total, currency)} across ${plural(ranked.length, "vendor")}.`,
      ...ranked
        .slice(0, 6)
        .map(
          (row, index) =>
            `${index + 1}. ${row.label} — ${formatMoney(row.amount, currency)} (${plural(row.count, "document")})`
        ),
    ];
    return {
      answer: lines.join("\n"),
      provider: "insights",
      documentIds: withTotal.slice(0, 6).map((doc) => doc.id),
      documents: evidenceOf(withTotal),
      breakdown: ranked.slice(0, 8),
    };
  }

  if (wantsByMonth) {
    if (!withTotal.length) {
      return {
        answer: `No documents with a parsed total were found${scopeNote}.`,
        provider: "insights",
        documentIds: [],
        documents: [],
        breakdown: [],
      };
    }
    const groups = new Map<string, { label: string; amount: number; count: number }>();
    for (const doc of withTotal) {
      const key = `${doc.date.getFullYear()}-${String(doc.date.getMonth() + 1).padStart(2, "0")}`;
      const label = `${MONTH_SHORT[doc.date.getMonth()]} ${doc.date.getFullYear()}`;
      const entry = groups.get(key) ?? { label, amount: 0, count: 0 };
      entry.amount += doc.total;
      entry.count += 1;
      groups.set(key, entry);
    }
    const rowsByMonth = Array.from(groups.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, value]) => value);
    const total = rowsByMonth.reduce((acc, row) => acc + row.amount, 0);
    const lines = [
      `Spend by month${scopeNote}: ${formatMoney(total, currency)} over ${plural(rowsByMonth.length, "month")}.`,
      ...rowsByMonth.map(
        (row) => `• ${row.label} — ${formatMoney(row.amount, currency)} (${plural(row.count, "document")})`
      ),
    ];
    return {
      answer: lines.join("\n"),
      provider: "insights",
      documentIds: withTotal.slice(0, 6).map((doc) => doc.id),
      documents: evidenceOf(withTotal),
      breakdown: rowsByMonth.map((row) => ({ label: row.label, amount: row.amount, count: row.count })),
    };
  }

  if (wantsCount) {
    if (!scoped.length) {
      return {
        answer: `No ready documents matched${scopeNote || " that question"}.`,
        provider: "insights",
        documentIds: [],
        documents: [],
        breakdown: [],
      };
    }
    const sum = withTotal.reduce((acc, doc) => acc + doc.total, 0);
    return {
      answer: `There ${scoped.length === 1 ? "is" : "are"} ${plural(scoped.length, "ready document")}${scopeNote}${
        withTotal.length ? `, with a combined total of ${formatMoney(sum, currency)}` : ""
      }.`,
      provider: "insights",
      documentIds: scoped.slice(0, 6).map((doc) => doc.id),
      documents: evidenceOf(scoped),
      breakdown: [],
    };
  }

  if (wantsMax || wantsMin) {
    if (!withTotal.length) {
      return {
        answer: `No documents with a parsed total were found${scopeNote}.`,
        provider: "insights",
        documentIds: [],
        documents: [],
        breakdown: [],
      };
    }
    const sorted = [...withTotal].sort((a, b) => (wantsMax ? b.total - a.total : a.total - b.total));
    const top = sorted[0];
    const lines = [
      `${wantsMax ? "Largest" : "Smallest"} document${scopeNote}: ${formatMoney(top.total, currency)} — ${top.filename}${
        top.vendor ? ` (${top.vendor})` : ""
      }, dated ${formatDateShort(top.date)}.`,
    ];
    const breakdown = sorted.slice(0, 6).map((doc) => ({
      label: doc.vendor || doc.filename,
      amount: doc.total,
      count: 1,
      documentId: doc.id,
    }));
    if (sorted.length > 1) {
      lines.push(
        `Next: ${sorted
          .slice(1, 4)
          .map((doc) => `${doc.filename} (${formatMoney(doc.total, currency)})`)
          .join(", ")}.`
      );
    }
    return {
      answer: lines.join("\n"),
      provider: "insights",
      documentIds: sorted.slice(0, 6).map((doc) => doc.id),
      documents: evidenceOf(sorted),
      breakdown,
    };
  }

  if (!withTotal.length) {
    return {
      answer: `No documents with a parsed total were found${scopeNote}. Try asking about counts, due dates, or a vendor name.`,
      provider: "insights",
      documentIds: scoped.slice(0, 6).map((doc) => doc.id),
      documents: evidenceOf(scoped),
      breakdown: [],
    };
  }

  const total = withTotal.reduce((acc, doc) => acc + doc.total, 0);
  const breakdown = [...withTotal]
    .sort((a, b) => b.total - a.total)
    .slice(0, 8)
    .map((doc) => ({
      label: doc.vendor || doc.filename,
      amount: doc.total,
      count: 1,
      documentId: doc.id,
    }));

  if (wantsAverage) {
    const average = total / withTotal.length;
    return {
      answer: `Average document total${scopeNote}: ${formatMoney(average, currency)} across ${plural(withTotal.length, "document")} (combined ${formatMoney(total, currency)}).`,
      provider: "insights",
      documentIds: withTotal.slice(0, 6).map((doc) => doc.id),
      documents: evidenceOf(withTotal),
      breakdown,
    };
  }

  const lines = [
    `Total${scopeNote}: ${formatMoney(total, currency)} across ${plural(withTotal.length, "document")}.`,
  ];
  const biggest = [...withTotal].sort((a, b) => b.total - a.total)[0];
  if (withTotal.length > 1) {
    lines.push(
      `Largest: ${biggest.filename}${biggest.vendor ? ` (${biggest.vendor})` : ""} — ${formatMoney(biggest.total, currency)}.`
    );
  }
  lines.push(`Ask “total spend by vendor”, “spend by month”, “largest invoice” or “what is overdue?” for more detail.`);
  return {
    answer: lines.join("\n"),
    provider: "insights",
    documentIds: withTotal.slice(0, 6).map((doc) => doc.id),
    documents: evidenceOf(withTotal),
    breakdown,
  };
}
