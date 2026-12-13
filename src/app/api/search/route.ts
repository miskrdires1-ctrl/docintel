import { NextResponse } from "next/server";
import { requireApiUser } from "@/lib/api";
import { searchDocuments } from "@/lib/search";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.user) return auth.response;

  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return NextResponse.json({ results: [] });

  const results = await searchDocuments(auth.user, q);
  return NextResponse.json({ results });
}

export const runtime = "nodejs";
