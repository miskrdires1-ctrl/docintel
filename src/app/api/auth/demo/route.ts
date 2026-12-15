import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createSession, hashPassword } from "@/lib/auth";
import { demoEnabled } from "@/lib/signup-policy";
import { clientIp, rateLimit } from "@/lib/rate-limit";

const DEMO_EMAIL = "demo@docintel.local";

function appOrigin(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || url.protocol.replace(":", "");
  return host ? `${proto}://${host}` : url.origin;
}

export async function POST(request: Request) {
  if (!demoEnabled()) {
    return NextResponse.json({ error: "The demo is not available right now." }, { status: 403 });
  }

  const limit = rateLimit(`demo:${clientIp(request)}`, 30, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { error: "Too many demo sessions started. Try again in a few minutes." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  let demo = await prisma.user.findUnique({ where: { email: DEMO_EMAIL } });
  if (!demo) {
    demo = await prisma.user.create({
      data: {
        email: DEMO_EMAIL,
        name: "Demo Visitor",
        passwordHash: await hashPassword(crypto.randomBytes(32).toString("hex")),
        role: "demo",
      },
    });
  } else if (demo.role !== "demo") {
    demo = await prisma.user.update({ where: { id: demo.id }, data: { role: "demo" } });
  }

  await createSession(demo.id);
  return NextResponse.redirect(`${appOrigin(request)}/app`, 303);
}

export const runtime = "nodejs";
