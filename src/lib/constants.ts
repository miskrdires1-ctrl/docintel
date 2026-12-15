export const FIELD_LABELS: Record<string, string> = {
  documentTitle: "Document title",
  vendor: "Vendor",
  customer: "Customer",
  invoiceNumber: "Invoice number",
  date: "Document date",
  dueDate: "Due date",
  subtotal: "Subtotal",
  tax: "Tax",
  total: "Total",
  currency: "Currency",
  paymentTerms: "Payment terms",
  partyA: "Party A",
  partyB: "Party B",
  effectiveDate: "Effective date",
  term: "Term",
  fee: "Fee",
  email: "Email",
  phone: "Phone",
  address: "Address",
};

export const FIELD_ORDER = Object.keys(FIELD_LABELS);

export const DOC_TYPES = ["invoice", "contract", "receipt", "statement", "report", "other"] as const;
export type DocType = (typeof DOC_TYPES)[number];

export function orderedFieldEntries(fields: Record<string, string>) {
  const known = FIELD_ORDER.filter((key) => fields[key]);
  const extra = Object.keys(fields).filter((key) => !FIELD_ORDER.includes(key) && fields[key]);
  return [...known, ...extra].map((key) => ({
    key,
    label: FIELD_LABELS[key] ?? key.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()),
    value: fields[key],
  }));
}
