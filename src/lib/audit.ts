import { prisma } from "./db";

interface ActivityInput {
  documentId?: string;
  userId?: string;
  type:
    | "uploaded"
    | "processed"
    | "failed"
    | "viewed"
    | "asked"
    | "exported"
    | "deleted"
    | "edited"
    | "reviewed"
    | "reprocessed"
    | "commented";
  meta?: unknown;
}

export async function logActivity(input: ActivityInput) {
  await prisma.activity
    .create({
      data: {
        documentId: input.documentId,
        userId: input.userId,
        type: input.type,
        meta: input.meta === undefined ? null : JSON.stringify(input.meta),
      },
    })
    .catch(() => undefined);
}

export async function logViewOnce(userId: string, documentId: string) {
  const since = new Date(Date.now() - 10 * 60 * 1000);
  const existing = await prisma.activity.findFirst({
    where: { documentId, userId, type: "viewed", createdAt: { gt: since } },
  });
  if (!existing) {
    await logActivity({ userId, documentId, type: "viewed" });
  }
}
