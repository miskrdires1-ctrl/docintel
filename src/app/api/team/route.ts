import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { badRequest, notFound, requireApiAdmin } from "@/lib/api";

export async function GET() {
  const auth = await requireApiAdmin();
  if (!auth.user) return auth.response;

  const users = await prisma.user.findMany({
    where: { role: { not: "demo" } },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
      _count: { select: { documents: true, questions: true } },
    },
  });

  return NextResponse.json({
    users: users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
      documentCount: user._count.documents,
      questionCount: user._count.questions,
    })),
  });
}

const patchSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(["admin", "member"]),
});

export async function PATCH(request: Request) {
  const auth = await requireApiAdmin();
  if (!auth.user) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return badRequest("Choose a valid user and role.");

  const target = await prisma.user.findUnique({ where: { id: parsed.data.userId } });
  if (!target) return notFound("User not found.");
  if (target.id === auth.user.id) {
    return badRequest("You cannot change your own role.");
  }

  if (target.role === "admin" && parsed.data.role === "member") {
    const adminCount = await prisma.user.count({ where: { role: "admin" } });
    if (adminCount <= 1) {
      return badRequest("At least one administrator is required.");
    }
  }

  const updated = await prisma.user.update({
    where: { id: target.id },
    data: { role: parsed.data.role },
  });

  return NextResponse.json({
    user: {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
    },
  });
}

export const runtime = "nodejs";
