import { NextResponse } from "next/server";
import { aiConfigured } from "@/lib/ai";
import { storageKind } from "@/lib/storage";

export async function GET() {
  return NextResponse.json({
    ok: true,
    time: new Date().toISOString(),
    storage: await storageKind(),
    ai: aiConfigured() ? "llm" : "mock",
  });
}
