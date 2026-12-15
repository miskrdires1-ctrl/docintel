import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { badRequest, requireApiWriter } from "@/lib/api";
import { hashPassword, verifyPassword } from "@/lib/auth";

const schema = z.object({
  currentPassword: z.string().min(1, "Enter your current password."),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters.")
    .max(128, "New password is too long."),
});

export async function POST(request: Request) {
  const auth = await requireApiWriter();
  if (!auth.user) return auth.response;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid request.");

  const user = await prisma.user.findUnique({ where: { id: auth.user.id } });
  if (!user) return badRequest("Account not found.");

  const valid = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
  if (!valid) return badRequest("Current password is incorrect.");
  if (await verifyPassword(parsed.data.newPassword, user.passwordHash)) {
    return badRequest("Choose a password that differs from the current one.");
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(parsed.data.newPassword) },
  });
  // Sign out every other session for this account; the current session stays active.
  const { cookies } = await import("next/headers");
  const store = await cookies();
  const token = store.get("docintel_session")?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { userId: user.id, token: { not: token } } });
  }

  return NextResponse.json({ ok: true });
}

export const runtime = "nodejs";
