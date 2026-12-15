import { prisma } from "./db";
import type { TemplateField, TemplateMap } from "./ai";
import { parseJson, type DocIssue, type FieldMeta, type LineItem } from "./types";
import { computeReviewStatus, validateDocument } from "./validation";

export async function loadTemplates(): Promise<TemplateMap> {
  const rows = await prisma.docTemplate.findMany().catch(() => []);
  const map: TemplateMap = {};
  for (const row of rows) {
    const parsed = parseJson<unknown>(row.fieldsJson, []);
    if (!Array.isArray(parsed)) continue;
    const fields: TemplateField[] = [];
    for (const entry of parsed) {
      if (typeof entry === "string" && entry.trim()) {
        fields.push({ name: entry.trim() });
        continue;
      }
      if (entry && typeof entry === "object") {
        const record = entry as Record<string, unknown>;
        const name = typeof record.name === "string" ? record.name.trim() : "";
        if (!name) continue;
        fields.push({
          name,
          label: typeof record.label === "string" ? record.label : undefined,
          required: Boolean(record.required),
        });
      }
    }
    map[row.docType] = fields;
  }
  return map;
}

export function revalidateFields(input: {
  docType: string | null;
  fields: Record<string, string>;
  fieldMeta: Record<string, FieldMeta>;
  lineItems: LineItem[];
  templates?: TemplateMap;
}): { issues: DocIssue[]; reviewStatus: "approved" | "needs_review" } {
  const extraIssues: DocIssue[] = [];
  for (const tpl of input.templates?.[input.docType ?? "other"] ?? []) {
    if (tpl.required && !input.fields[tpl.name]) {
      extraIssues.push({
        code: "missing_field",
        severity: "error",
        message: `Required template field "${tpl.label ?? tpl.name}" was not found.`,
      });
    }
  }
  const issues = validateDocument({
    docType: input.docType,
    fields: input.fields,
    fieldMeta: input.fieldMeta,
    lineItems: input.lineItems,
    extraIssues,
  });
  return { issues, reviewStatus: computeReviewStatus(issues) };
}
