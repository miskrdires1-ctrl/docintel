import type { DocType } from "./constants";
import type { LineItem } from "./types";

const DATE_SRC = String.raw`([A-Z][a-z]+ \d{1,2},? \d{4}|\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}|\d{4}-\d{2}-\d{2})`;

const COMPANY_RE =
  /(?:inc|llc|ltd|corp|co|company|gmbh|ag|plc|llp|partners|group|holdings|ventures)\.?$/i;

const DOC_WORDS = /^(invoice|receipt|statement|report|contract|agreement|purchase order|po)\b/i;
const ADDRESS_RE =
  /\d{1,6}\s+[A-Za-z][^\n,]{2,50},\s*[A-Za-z][A-Za-z .-]{2,40},\s*[A-Z]{2}\s*\d{5}/;

const CURRENCY_CODES: Record<string, string> = { $: "USD", "€": "EUR", "£": "GBP" };

const ACRONYMS: Record<string, string> = {
  llc: "LLC",
  llp: "LLP",
  inc: "Inc",
  ltd: "Ltd",
  corp: "Corp",
  gmbh: "GmbH",
  plc: "PLC",
  pc: "PC",
  ag: "AG",
  usa: "USA",
  dba: "DBA",
};

function fixAcronyms(value: string) {
  return value.replace(/\b[A-Za-z]{2,5}\b/g, (word) => ACRONYMS[word.toLowerCase()] ?? word);
}

function firstLineTitleCase(value: string) {
  if (value !== value.toUpperCase()) return fixAcronyms(value);
  const titled = value
    .toLowerCase()
    .replace(/\b([a-z])/g, (match) => match.toUpperCase())
    .replace(/\b(Of|And|The|For|To)\b/g, (match) => match.toLowerCase());
  return fixAcronyms(titled);
}

const LINE_ITEM_EXCLUDE =
  /\b(sub\s*-?\s*total|total|sales\s+tax|tax|vat|gst|balance|amount\s+due|discount|shipping|thank\s+you|qty|quantity|description|unit\s+price|unit\s+cost|rate|invoice|page\s+\d)\b/i;

function parseAmount(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const match = raw.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
}

function cleanItemDescription(raw: string) {
  return raw
    .replace(/^[\s•*\-–—]+/, "")
    .replace(/[\s,;:.\-–—]+$/, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 120);
}

export function extractLineItems(text: string): LineItem[] {
  const lines = text
    .split("\n")
    .map((line) => line.replace(/\s+$/, "").trim())
    .filter(Boolean);

  const items: LineItem[] = [];
  const amountSrc = String.raw`[$€£]\s?[\d,]+(?:\.\d{2})?|\d[\d,]*\.\d{2}`;
  const tableRow = new RegExp(
    String.raw`^(.{3,100}?)\s{1,}(?:x\s*)?(\d{1,5})\s+(?:[$€£]\s?)?[\d,]+(?:\.\d{2})?\s+(${amountSrc})$`
  );
  const simpleRow = new RegExp(String.raw`^([A-Za-z0-9][^$€£]{2,95}?)\s{1,}(${amountSrc})$`);

  let start = 0;
  let end = lines.length;
  const headerIndex = lines.findIndex(
    (line) => /description|item/i.test(line) && /(qty|quantity)/i.test(line) && /(rate|price|amount)/i.test(line)
  );
  if (headerIndex >= 0) {
    start = headerIndex + 1;
    for (let i = start; i < lines.length; i += 1) {
      if (/^(sub\s*-?\s*total|total|tax|sales\s+tax|amount\s+due|balance)\b/i.test(lines[i])) {
        end = i;
        break;
      }
    }
  }

  for (let i = start; i < end && items.length < 60; i += 1) {
    const line = lines[i];
    if (line.length < 6 || line.length > 140 || LINE_ITEM_EXCLUDE.test(line)) continue;

    const table = tableRow.exec(line);
    if (table) {
      const description = cleanItemDescription(table[1]);
      const amount = parseAmount(table[3]);
      if (description.length >= 2 && amount != null) {
        items.push({
          description,
          quantity: parseAmount(table[2]),
          unitPrice: null,
          amount,
        });
        continue;
      }
    }

    const simple = simpleRow.exec(line);
    if (simple) {
      const description = cleanItemDescription(simple[1]);
      const amount = parseAmount(simple[2]);
      const hasCurrency = /[$€£]/.test(simple[2]);
      if (description.length >= 3 && amount != null && (hasCurrency || /\.\d{2}$/.test(simple[2]))) {
        items.push({ description, quantity: null, unitPrice: null, amount });
      }
    }
  }

  return items;
}

export function cleanValue(value: string | undefined | null) {
  if (!value) return undefined;
  const cleaned = value
    .replace(/\s*\([^)]*\)\s*/g, " ")
    .replace(/[\s,;:]+$/, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned.length ? cleaned : undefined;
}

function buildSummarySentence(text: string, minLength = 40) {
  const sentences = text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9])|\n{2,}/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length >= minLength && !/^[A-Z0-9\s.&,-]+$/.test(sentence));
  return sentences[0];
}

export function classifyDocument(text: string, filename = ""): DocType {
  const lower = `${filename}\n${text}`.toLowerCase();
  const head = lower.slice(0, 400);
  const invoiceSignal = /\bbill to\b|\bremit to\b|\bamount due\b|invoice\s*(?:number|no\.?|#)/.test(lower);
  if ((/\breceipt\b/.test(filename.toLowerCase()) || /\breceipt\b/.test(head)) && !invoiceSignal) {
    return "receipt";
  }
  if (/\breceipt\b/.test(lower) && !/\binvoice\b/.test(lower)) return "receipt";
  if (
    /(master services agreement|service agreement|services agreement|this agreement|contract\b|hereby\b|terms and conditions)/.test(
      lower
    )
  ) {
    return "contract";
  }
  if (/\binvoice\b|\binv[- ]?\d|amount due|bill to|remit to/.test(lower)) return "invoice";
  if (/\bstatement\b|account summary|opening balance|closing balance/.test(lower)) {
    return "statement";
  }
  if (/\breport\b|\bfindings\b|\banalysis\b|quarterly review/.test(lower)) return "report";
  if (/\binvoice\b/.test(filename.toLowerCase())) return "invoice";
  if (/\breceipt\b/.test(filename.toLowerCase())) return "receipt";
  if (/\bcontract\b|\bagreement\b/.test(filename.toLowerCase())) return "contract";
  return "other";
}

export function extractFields(text: string): Record<string, string> {
  const fields: Record<string, string> = {};
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const email = text.match(/[\w.+-]+@[\w-]+\.[\w.-]+/);
  if (email) fields.email = email[0].replace(/[.,;]+$/, "");

  const phone = text.match(/(?:\+?\d{1,3}[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/);
  if (phone) fields.phone = phone[0].trim();

  const address = text.match(ADDRESS_RE);
  if (address) fields.address = address[0].replace(/\s+/g, " ").trim();

  const reference =
    text.match(
      /(?:invoice|inv|receipt|po|purchase order|order)\s*(?:number|no\.?|#)\s*[:#]?\s*([A-Z0-9][A-Z0-9/-]{0,})/i
    ) ?? text.match(/\b(?:invoice|receipt)\s*[:#-]?\s*([A-Z]{2,8}[- ]?\d{3,})\b/i);
  if (reference) fields.invoiceNumber = reference[1].trim();

  const dueDate = text.match(new RegExp(`\\bdue\\s*date\\b\\s*[:\\-]?\\s*${DATE_SRC}`, "i"));
  if (dueDate) fields.dueDate = dueDate[1].trim();

  const labelledDate = text.match(
    new RegExp(
      `(?:invoice\\s*date|statement\\s*date|date\\s*of\\s*issue|dated|^date)\\s*[:\\-]?\\s*${DATE_SRC}`,
      "im"
    )
  );
  const anyDate = labelledDate ?? text.match(new RegExp(DATE_SRC));
  if (anyDate) fields.date = (labelledDate ? labelledDate[1] : anyDate[0]).trim();

  const strongTotal = text.match(
    /(?:grand\s*total|total\s*due|amount\s*due|balance\s*due|total\s*paid|total\s*amount)\s*[:\-]?\s*([$€£]?\s?\d[\d,]*(?:\.\d{2})?)/i
  );
  const weakTotal = text.match(/(?:\btotal\b|\bamount\b)[^\n:]{0,18}[:\-]\s*([$€£]?\s?\d[\d,]*(?:\.\d{2})?)/i);
  const totalMatch = strongTotal ?? weakTotal;
  if (totalMatch) {
    fields.total = totalMatch[1].replace(/\s+/g, "");
    const symbol = fields.total[0];
    if (CURRENCY_CODES[symbol]) fields.currency = CURRENCY_CODES[symbol];
  }

  const subtotalMatch = text.match(
    /\bsub\s*-?\s*total\b\s*[:\-]?\s*([$€£]?\s?\d[\d,]*(?:\.\d{2})?)/i
  );
  if (subtotalMatch) {
    fields.subtotal = subtotalMatch[1].replace(/\s+/g, "");
    const symbol = fields.subtotal[0];
    if (!fields.currency && CURRENCY_CODES[symbol]) fields.currency = CURRENCY_CODES[symbol];
  }

  const taxMatch = text.match(
    /\b(?:sales\s+|vat\s+|gst\s+)?tax\b(?:\s*\([^)]*\))?\s*[:\-]?\s*([$€£]?\s?\d[\d,]*(?:\.\d{2})?)/i
  );
  if (taxMatch) {
    fields.tax = taxMatch[1].replace(/\s+/g, "");
    const symbol = fields.tax[0];
    if (!fields.currency && CURRENCY_CODES[symbol]) fields.currency = CURRENCY_CODES[symbol];
  }

  const paymentTerms = text.match(/(?:payment\s*terms?|terms)\s*[:\-]?\s*(net\s*\d+)/i) ?? text.match(/\bnet\s*\d+\b/i);
  if (paymentTerms) {
    fields.paymentTerms = (/net\s*\d+/i.exec(paymentTerms[0])?.[0] ?? paymentTerms[0]).replace(/\s+/g, " ");
  }

  const billTo = text.match(/bill(?:ed)?\s*to\s*[:\-]?[ \t]*(?:\n\s*)?([^\n]+)/i);
  const guest = text.match(/(?:guest|sold\s*to|client|customer|prepared\s*for)\s*[:\-]\s*([^\n]+)/i);
  const customer = cleanValue(billTo?.[1] ?? guest?.[1]);
  if (customer && !DOC_WORDS.test(customer)) fields.customer = firstLineTitleCase(customer);

  const billToIndex = lines.findIndex((line) => /bill\s*to/i.test(line));
  const scanLimit = billToIndex > 0 ? billToIndex : Math.min(lines.length, 15);
  let vendor: string | undefined;
  for (let i = 0; i < scanLimit; i += 1) {
    const line = lines[i];
    if (line.length > 80 || DOC_WORDS.test(line)) continue;
    if (COMPANY_RE.test(line)) {
      vendor = line;
      break;
    }
  }
  if (!vendor) {
    const first = lines.find(
      (line) =>
        line.length >= 3 &&
        line.length <= 60 &&
        /[A-Za-z]{3}/.test(line) &&
        !DOC_WORDS.test(line) &&
        !/@|\d{5}/.test(line) &&
        !/^\d/.test(line)
    );
    vendor = first;
  }
  if (vendor) fields.vendor = firstLineTitleCase(cleanValue(vendor) ?? vendor);

  const contractTitle = lines.find(
    (line) => /agreement|contract/i.test(line) && line.length >= 8 && line.length <= 90
  );
  if (contractTitle) fields.documentTitle = firstLineTitleCase(cleanValue(contractTitle) ?? contractTitle);

  const between = text.match(/\bbetween\s+([^\n]+?)\s+and\s+([^\n]+?)(?:[.,;\n]|$)/i);
  if (between) {
    const partyA = cleanValue(between[1]);
    const partyB = cleanValue(between[2]);
    if (partyA) fields.partyA = partyA;
    if (partyB) fields.partyB = partyB;
  }

  const effectiveDate =
    text.match(new RegExp(`effective\\s*(?:date|as\\s*of)?\\s*[:\\-]?\\s*${DATE_SRC}`, "i")) ??
    text.match(new RegExp(`\\bas\\s*of\\s*${DATE_SRC}`, "i"));
  if (effectiveDate) fields.effectiveDate = effectiveDate[1].trim();

  const term = text.match(/(?:initial\s*term|term|duration)\s*[:\-]?\s*(\d+\s*(?:months?|years?))/i);
  if (term) fields.term = term[1].replace(/\s+/g, " ");

  const fee = text.match(
    /(?:monthly\s*fee|contract\s*value|compensation|fee)\s*[:\-]?\s*([$€£]\s?[\d,]+(?:\.\d{2})?)/i
  );
  if (fee) fields.fee = fee[1].replace(/\s+/g, "");

  return fields;
}

export function buildMockSummary(
  docType: DocType,
  fields: Record<string, string>,
  text: string
): string {
  const parts: string[] = [];

  if (docType === "invoice" || docType === "receipt") {
    const label = docType === "invoice" ? "Invoice" : "Receipt";
    const reference = fields.invoiceNumber ? ` ${fields.invoiceNumber}` : "";
    const from = fields.vendor ? ` from ${fields.vendor}` : "";
    const to = fields.customer ? ` to ${fields.customer}` : "";
    const dated = fields.date ? `, dated ${fields.date}` : "";
    parts.push(`${label}${reference}${from}${to}${dated}.`);
    if (fields.total) {
      const due = fields.dueDate ? `, payable by ${fields.dueDate}` : "";
      parts.push(`${docType === "receipt" ? "Total paid" : "Total due"}: ${fields.total}${due}.`);
    }
    if (fields.paymentTerms) parts.push(`Payment terms: ${fields.paymentTerms}.`);
  } else if (docType === "contract") {
    if (fields.documentTitle) parts.push(`${fields.documentTitle}.`);
    if (fields.partyA && fields.partyB) {
      parts.push(`Between ${fields.partyA} and ${fields.partyB}.`);
    } else if (fields.partyA || fields.partyB) {
      parts.push(`Party: ${fields.partyA ?? fields.partyB}.`);
    }
    if (fields.effectiveDate) parts.push(`Effective ${fields.effectiveDate}.`);
    if (fields.term) parts.push(`Initial term: ${fields.term}.`);
    if (fields.fee) parts.push(`Fee: ${fields.fee}.`);
    if (parts.length < 3) {
      const first = buildSummarySentence(text, 60);
      if (first) parts.push(first);
    }
  } else {
    if (fields.vendor) parts.push(`Source: ${fields.vendor}.`);
    if (fields.date) parts.push(`Dated ${fields.date}.`);
    const first = buildSummarySentence(text, 30);
    if (first) parts.push(first);
  }

  const summary = parts
    .join(" ")
    .replace(/\s+/g, " ")
    .replace(/\s([.,])/g, "$1")
    .trim();

  if (summary.length < 25) {
    return "No summary could be generated from the extracted text.";
  }
  return summary.slice(0, 700);
}

const STOP_WORDS = new Set(
  "a an and are as at be by can could did do does for from has have how i if in is it its me my of on or our should than that the their there this to was we were what when where which who why will with you your".split(
    " "
  )
);

export function tokenize(input: string) {
  return (input.toLowerCase().match(/[a-z0-9][a-z0-9'$€£.,-]*/g) ?? [])
    .map((token) => token.replace(/[.,]+$/, ""))
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

function endSentence(text: string) {
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

function answerFromFields(question: string, fields: Record<string, string>) {
  const q = question.toLowerCase();
  if (/(invoice|reference|receipt|order)\s*(number|no|#)|what('s| is) the (invoice|reference)/.test(q) && fields.invoiceNumber) {
    return `The reference number is ${fields.invoiceNumber}.`;
  }
  if (/(how much|total|amount|cost|price)/.test(q) && fields.total) {
    const due = fields.dueDate && /\bdue\b|\bwhen\b/.test(q) ? `, due ${fields.dueDate}` : "";
    return `The total amount is ${fields.total}${due}.`;
  }
  if (/\bdue\b/.test(q) && fields.dueDate) {
    return `Payment is due on ${fields.dueDate}.`;
  }
  if (/\b(parties|party)\b/.test(q) && fields.partyA) {
    return endSentence(`The parties are ${fields.partyA}${fields.partyB ? ` and ${fields.partyB}` : ""}`);
  }
  if (/\bwho\b.*\b(vendor|seller|issued|from)\b|\bvendor\b|\bissued by\b/.test(q) && fields.vendor) {
    return endSentence(`The vendor is ${fields.vendor}`);
  }
  if (/(customer|bill to|billed|buyer|client|who.*to)/.test(q) && (fields.customer || fields.partyB)) {
    return endSentence(`The customer is ${fields.customer ?? fields.partyB}`);
  }
  if (/\b(effective|start)\b.*\bdate\b/.test(q) && fields.effectiveDate) {
    return `The effective date is ${fields.effectiveDate}.`;
  }
  if (/\bterm\b|\bduration\b/.test(q) && fields.term) {
    return `The initial term is ${fields.term}.`;
  }
  if (/\bfee\b|\bpaid\b|\bprice\b/.test(q) && fields.fee) {
    return `The fee is ${fields.fee}.`;
  }
  if (/\be-?mail\b/.test(q) && fields.email) {
    return `The email address is ${fields.email}.`;
  }
  if (/\bphone\b|\btelephone\b|\bcontact number\b/.test(q) && fields.phone) {
    return `The phone number is ${fields.phone}.`;
  }
  if (/\bdate\b|\bwhen\b/.test(q) && fields.date) {
    return `The document date is ${fields.date}.`;
  }
  return null;
}

export function mockAnswer(question: string, text: string, fields: Record<string, string>) {
  const direct = answerFromFields(question, fields);
  if (direct) return direct;

  const tokens = tokenize(question);
  if (!tokens.length) return "Ask a question about this document and I'll look it up in the text.";

  const sentences = text
    .replace(/\n+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20);

  const q = question.toLowerCase();
  const ranked = sentences
    .map((sentence) => {
      const lower = sentence.toLowerCase();
      let score = 0;
      for (const token of tokens) {
        if (lower.includes(token)) score += 1;
      }
      if (/(total|amount|cost|price|how much)/.test(q) && /(total|amount|due|subtotal)/.test(lower)) score += 2;
      if (/\bdate\b|\bwhen\b/.test(q) && /(date|20\d{2}|january|february|march|april|may|june|july|august|september|october|november|december)/.test(lower)) score += 1;
      if (/\bwho\b|\bparty\b|\bparties\b/.test(q) && /(llc|inc|ltd|corp|llp|group|company)/.test(lower)) score += 1;
      if (/\bterm\b|\bduration\b|\bperiod\b/.test(q) && /(months?|years?)/.test(lower)) score += 1;
      return { sentence, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  if (!ranked.length) {
    return "I couldn't find that in this document's extracted text. Try rephrasing the question or checking another document.";
  }

  const best = ranked[0];
  const supporting = ranked[1] && ranked[1].score >= Math.max(2, best.score * 0.6) ? ranked[1] : null;
  const quote = [best.sentence, supporting?.sentence].filter(Boolean).join(" ").slice(0, 600);
  return `From the document: “${quote}”`;
}
