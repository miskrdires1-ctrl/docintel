import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  cleanupExpiredSessions,
  createSession,
  loginSchema,
  verifyPassword,
} from "@/lib/auth";
import { badRequest } from "@/lib/api";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return badRequest("Enter your email and password.");

  const email = parsed.data.email.toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    return NextResponse.json(
      { error: "Incorrect email or password." },
      { status: 401 }
    );
  }

  await createSession(user.id);
  void cleanupExpiredSessions().catch(() => undefined);

  return NextResponse.json({
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  });
}

export const runtime = "nodejs";
