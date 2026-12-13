import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  cleanupExpiredSessions,
  createSession,
  hashPassword,
  signupSchema,
} from "@/lib/auth";
import { badRequest } from "@/lib/api";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = signupSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(
      parsed.error.issues[0]?.message ?? "Enter a name, a valid email and a password of 8+ characters."
    );
  }

  const email = parsed.data.email.toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json(
      { error: "An account with this email already exists." },
      { status: 409 }
    );
  }

  const count = await prisma.user.count();
  const user = await prisma.user.create({
    data: {
      email,
      name: parsed.data.name,
      passwordHash: await hashPassword(parsed.data.password),
      role: count === 0 ? "admin" : "member",
    },
  });

  await createSession(user.id);
  void cleanupExpiredSessions().catch(() => undefined);

  return NextResponse.json({
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  });
}

export const runtime = "nodejs";
