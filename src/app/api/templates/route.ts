import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { badRequest, requireApiAdmin, requireApiUser } from "@/lib/api";
import { DOC_TYPES } from "@/lib/constants";
import { loadTemplates } from "@/lib/templates";

export async function GET() {
  const auth = await requireApiUser();
  if (!auth.user) return auth.response;

  const map = await loadTemplates();
  return NextResponse.json({
    templates: Object.fromEntries(DOC_TYPES.map((type) => [type, map[type] ?? []])),
  });
}

const schema = z.object({
  docType: z.enum(DOC_TYPES),
  fields: z
    .array(
      z.object({
        name: z
          .string()
          .trim()
          .regex(/^[A-Za-z][A-Za-z0-9_ ]{0,40}$/, "Field names must be alphanumeric (camelCase works best)."),
        label: z.string().trim().max(60).optional(),
        required: z.boolean().optional().default(false),
      })
    )
    .max(30),
});

export async function PUT(request: Request) {
  const auth = await requireApiAdmin();
  if (!auth.user) return auth.response;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message ?? "Invalid template.");
  }

  const { docType, fields } = parsed.data;
  const cleaned = fields.map((field) => ({
    name: field.name,
    ...(field.label ? { label: field.label } : {}),
    required: Boolean(field.required),
  }));

  if (!cleaned.length) {
    await prisma.docTemplate.deleteMany({ where: { docType } });
  } else {
    const fieldsJson = JSON.stringify(cleaned);
    await prisma.docTemplate.upsert({
      where: { docType },
      update: { fieldsJson },
      create: { docType, fieldsJson },
    });
  }

  return NextResponse.json({ docType, fields: cleaned });
}

export const runtime = "nodejs";
