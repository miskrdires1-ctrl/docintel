import type { User } from "@prisma/client";
import { prisma } from "./db";
import { parseFields, type SearchResult } from "./types";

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

export async function searchDocuments(user: User, query: string): Promise<SearchResult[]> {
  const tokens = queryTokens(query.trim().slice(0, 200));
  if (!tokens.length) return [];

  const access = user.role === "admin" ? {} : { ownerId: user.id };

  const docs = await prisma.document.findMany({
    where: {
      ...access,
      status: "ready",
      OR: tokens.flatMap((token) => [
        { text: { contains: token } },
        { filename: { contains: token } },
        { fieldsJson: { contains: token } },
      ]),
    },
    orderBy: { createdAt: "desc" },
    take: 40,
  });

  const results = docs.map((doc) => {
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

  return results.sort((a, b) => b.score - a.score).slice(0, 30);
}
