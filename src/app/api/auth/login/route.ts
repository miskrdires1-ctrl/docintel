import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  cleanupExpiredSessions,
  createSession,
  loginSchema,
  verifyPassword,
} from "@/lib/auth";
import { badRequest } from "@/lib/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";

function tooMany(retryAfterSec: number) {
  return NextResponse.json(
    { error: "Too many sign-in attempts. Wait a few minutes and try again." },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
  );
}

export async function POST(request: Request) {
  const ip = clientIp(request);
  const byIp = rateLimit(`login:${ip}`, 20, 10 * 60 * 1000);
  if (!byIp.ok) return tooMany(byIp.retryAfterSec);

  const body = await request.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return badRequest("Enter your email and password.");

  const email = parsed.data.email.toLowerCase();
  const byAccount = rateLimit(`login:${ip}:${email}`, 8, 10 * 60 * 1000);
  if (!byAccount.ok) return tooMany(byAccount.retryAfterSec);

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
