import type { Prisma, User } from "@prisma/client";
import { prisma } from "./db";
import { seesAllDocuments } from "./auth";
import { parseFields, type SearchResult } from "./types";
import { parseMoney } from "./validation";

function queryTokens(query: string) {
  const matches = query.toLowerCase().match(/[a-z0-9][a-z0-9$€£.,-]*/g) ?? [];
  return Array.from(
    new Set(
      matches
        .map((token) => token.replace(/[.,]+$/, ""))
        .filter((token) => token.length > 1 && token.length < 40)
    )
  ).slice(0, 6);
}

function buildSnippet(text: string, index: number, spanBefore = 100, spanAfter = 220) {
  if (index < 0) {
    return text.slice(0, 200).replace(/\s+/g, " ").trim();
  }
  const start = Math.max(0, index - spanBefore);
  const end = Math.min(text.length, index + spanAfter);
  const slice = text.slice(start, end).replace(/\s+/g, " ").trim();
  return `${start > 0 ? "…" : ""}${slice}${end < text.length ? "…" : ""}`;
}

export interface SearchFilters {
  type?: string | null;
  status?: string | null;
  review?: string | null;
  ownerId?: string | null;
  tag?: string | null;
  from?: string | null;
  to?: string | null;
  min?: number | null;
  max?: number | null;
}

export function hasActiveFilters(filters: SearchFilters) {
  return Boolean(
    filters.type ||
      filters.status ||
      filters.review ||
      filters.ownerId ||
      filters.tag ||
      filters.from ||
      filters.to ||
      filters.min != null ||
      filters.max != null
  );
}

export async function searchDocuments(
  user: User,
  query: string,
  filters: SearchFilters = {}
): Promise<SearchResult[]> {
  const tokens = queryTokens(query.trim().slice(0, 200));
  if (!tokens.length && !hasActiveFilters(filters)) return [];

  const where: Prisma.DocumentWhereInput = {
    ...(seesAllDocuments(user)
      ? filters.ownerId
        ? { ownerId: filters.ownerId }
        : {}
      : { ownerId: user.id }),
    ...(filters.status ? { status: filters.status } : { status: "ready" }),
    ...(filters.type ? { docType: filters.type } : {}),
    ...(filters.review ? { reviewStatus: filters.review } : {}),
    ...(filters.tag ? { tags: { some: { name: filters.tag } } } : {}),
  };

  const createdAt: Prisma.DateTimeFilter = {};
  if (filters.from) {
    const from = new Date(filters.from);
    if (!Number.isNaN(from.getTime())) createdAt.gte = from;
  }
  if (filters.to) {
    const to = new Date(filters.to);
    if (!Number.isNaN(to.getTime())) {
      to.setHours(23, 59, 59, 999);
      createdAt.lte = to;
    }
  }
  if (Object.keys(createdAt).length) where.createdAt = createdAt;

  if (tokens.length) {
    where.OR = tokens.flatMap((token) => [
      { text: { contains: token } },
      { filename: { contains: token } },
      { fieldsJson: { contains: token } },
      { summary: { contains: token } },
      { tags: { some: { name: { contains: token } } } },
    ]);
  }

  const docs = await prisma.document.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 80,
  });

  const amountActive = filters.min != null || filters.max != null;

  const results = docs
    .filter((doc) => {
      if (!amountActive) return true;
      const total = parseMoney(parseFields(doc.fieldsJson).total);
      if (total == null) return false;
      if (filters.min != null && total < filters.min) return false;
      if (filters.max != null && total > filters.max) return false;
      return true;
    })
    .map((doc) => {
      const lowerText = doc.text.toLowerCase();
      const lowerName = doc.filename.toLowerCase();
      const fields = parseFields(doc.fieldsJson);
      const fieldValues = Object.values(fields).map((value) => value.toLowerCase());

      let score = 0;
      let firstIndex = -1;

      for (const token of tokens) {
        if (lowerName.includes(token)) score += 6;
        if (fieldValues.some((value) => value.includes(token))) score += 3;

        let searchFrom = 0;
        let occurrences = 0;
        let position = lowerText.indexOf(token, searchFrom);
        while (position !== -1 && occurrences < 25) {
          occurrences += 1;
          if (firstIndex === -1 || position < firstIndex) firstIndex = position;
          searchFrom = position + token.length;
          position = lowerText.indexOf(token, searchFrom);
        }
        score += occurrences;
      }

      return {
        id: doc.id,
        filename: doc.filename,
        docType: doc.docType,
        summary: doc.summary,
        createdAt: doc.createdAt.toISOString(),
        score,
        snippet: buildSnippet(doc.text, firstIndex),
      };
    });

  return results.sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt)).slice(0, 40);
}
