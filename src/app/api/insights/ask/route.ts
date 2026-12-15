import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { askInsights } from "@/lib/insights";

export const runtime = "nodejs";

const schema = z.object({
  question: z.string().trim().min(2).max(500),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ask a question first." }, { status: 400 });
  }

  try {
    const result = await askInsights(parsed.data.question, user);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Insights error", error);
    return NextResponse.json(
      { error: "Could not answer that question right now. Please try again." },
      { status: 500 }
    );
  }
}
