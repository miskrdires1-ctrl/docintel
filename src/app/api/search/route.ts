import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api";
import { searchDocuments, type SearchFilters } from "@/lib/search";
import { parseMoney } from "@/lib/validation";

function numberParam(value: string | null) {
  if (!value?.trim()) return null;
  const num = parseMoney(value);
  return num == null ? null : num;
}

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.user) return auth.response;

  const params = new URL(request.url).searchParams;
  const q = params.get("q")?.trim() ?? "";
  const filters: SearchFilters = {
    type: params.get("type")?.trim() || null,
    status: params.get("status")?.trim() || null,
    review: params.get("review")?.trim() || null,
    ownerId: params.get("owner")?.trim() || null,
    tag: params.get("tag")?.trim() || null,
    from: params.get("from")?.trim() || null,
    to: params.get("to")?.trim() || null,
    min: numberParam(params.get("min")),
    max: numberParam(params.get("max")),
  };

  const results = await searchDocuments(auth.user, q, filters);
  return NextResponse.json({ results });
}

export const runtime = "nodejs";
