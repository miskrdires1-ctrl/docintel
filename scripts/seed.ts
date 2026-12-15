import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { PrismaClient } from "@prisma/client";
import { analyzeDocument, answerQuestion } from "../src/lib/ai";
import { cleanText } from "../src/lib/ocr";
import { putObject } from "../src/lib/storage";

const prisma = new PrismaClient();

interface DemoDoc {
  owner: "admin" | "member";
  filename: string;
  daysAgo: number;
  lines: string[];
  questions?: string[];
  exported?: boolean;
}

const DOCS: DemoDoc[] = [
  {
    owner: "admin",
    filename: "invoice-2026-0142.pdf",
    daysAgo: 2,
    exported: true,
    questions: [
      "What is the total amount due?",
      "When is the payment due?",
      "Who issued this invoice?",
    ],
    lines: [
      "NORTHWIND SUPPLY CO.",
      "2100 Harbor Street, Seattle, WA 98101",
      "support@northwindsupply.com  |  (206) 555-0148",
      "",
      "INVOICE",
      "",
      "Invoice Number: INV-2026-0142",
      "Invoice Date: March 4, 2026",
      "Due Date: April 3, 2026",
      "",
      "Bill To:",
      "Acme Studios Inc.",
      "88 Beacon Avenue, Suite 400",
      "Portland, OR 97205",
      "",
      "Description                      Qty    Unit Price      Amount",
      "Premium copy paper                12      $120.00      $1,440.00",
      "Archival storage boxes            20       $86.50      $1,730.00",
      "Desktop scanner stand              4      $412.50      $1,650.00",
      "",
      "Subtotal: $4,820.00",
      "Tax (0%): $0.00",
      "Total Due: $4,820.00",
      "",
      "Payment Terms: Net 30",
    ],
  },
  {
    owner: "admin",
    filename: "master-services-agreement.pdf",
    daysAgo: 6,
    questions: ["Who are the parties to this agreement?", "What is the initial term?"],
    lines: [
      "MASTER SERVICES AGREEMENT",
      "",
      "This Master Services Agreement is entered into as of February 1, 2026, by and",
      "between Brightline Partners LLP and Acme Studios Inc.",
      "",
      "Effective Date: February 1, 2026",
      "Initial Term: 12 months",
      "Monthly Fee: $12,500.00",
      "Payment Terms: Net 30",
      "",
      "1. SERVICES",
      "Provider will deliver product design and engineering services as described in",
      "each statement of work issued under this Agreement.",
      "",
      "2. PAYMENT",
      "Client will pay the monthly fee within thirty days of each invoice.",
      "",
      "3. TERM AND TERMINATION",
      "Either party may terminate this Agreement with sixty days written notice.",
    ],
  },
  {
    owner: "admin",
    filename: "harborview-receipt.pdf",
    daysAgo: 9,
    lines: [
      "HARBORVIEW HOTEL",
      "Pier 12, San Francisco, CA 94111",
      "(415) 555-0192",
      "",
      "RECEIPT",
      "",
      "Receipt Number: RCPT-88213",
      "Date: January 9, 2026",
      "Guest: Alex Rivera",
      "",
      "Room charge: $540.00",
      "Parking: $48.00",
      "Service fee: $24.40",
      "",
      "Total Paid: $612.40",
      "",
      "Paid with Visa ending 4421.",
    ],
  },
  {
    owner: "member",
    filename: "meridian-invoice-2026-0157.pdf",
    daysAgo: 1,
    questions: ["What is the total?"],
    lines: [
      "MERIDIAN CLOUD SERVICES LLC",
      "500 Market Street, Denver, CO 80202",
      "billing@meridiancloud.io",
      "",
      "INVOICE",
      "",
      "Invoice Number: INV-2026-0157",
      "Invoice Date: March 18, 2026",
      "Due Date: April 17, 2026",
      "",
      "Bill To:",
      "Brightline Partners LLP",
      "1400 Wewatta Street, Denver, CO 80202",
      "",
      "Cloud platform: monthly subscription      $7,800.00",
      "Additional storage                          $1,440.00",
      "",
      "Subtotal: $9,240.00",
      "Tax (0%): $0.00",
      "Total Due: $9,240.00",
      "",
      "Payment Terms: Net 30",
    ],
  },
];

async function createPdf(lines: string[]) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(lines[0] ?? "Document");
  pdf.setCreator("DocIntel demo data");
  const page = pdf.addPage([612, 792]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  let y = 740;
  for (const line of lines) {
    const heading =
      line.trim().length > 3 &&
      line === line.toUpperCase() &&
      /[A-Z]/.test(line) &&
      !/[a-z]/.test(line);
    if (line) {
      page.drawText(line, {
        x: 56,
        y,
        size: heading ? 13 : 10.5,
        font: heading ? bold : regular,
        color: rgb(0.08, 0.12, 0.2),
      });
    }
    y -= heading ? 22 : 16;
    if (y < 56) break;
  }

  return Buffer.from(await pdf.save());
}

async function main() {
  console.log("Resetting demo data…");
  await prisma.activity.deleteMany();
  await prisma.question.deleteMany();
  await prisma.comment.deleteMany();
  await prisma.document.deleteMany();
  await prisma.tag.deleteMany();
  await prisma.session.deleteMany();
  await prisma.user.deleteMany();
  await fs.rm(path.join(process.cwd(), "data", "uploads"), {
    recursive: true,
    force: true,
  });

  const admin = await prisma.user.create({
    data: {
      name: "Jordan Blake",
      email: "admin@docintel.local",
      passwordHash: await bcrypt.hash("Admin12345!", 10),
      role: "admin",
    },
  });
  const member = await prisma.user.create({
    data: {
      name: "Alex Rivera",
      email: "alex@docintel.local",
      passwordHash: await bcrypt.hash("Member12345!", 10),
      role: "member",
    },
  });

  for (const demo of DOCS) {
    const owner = demo.owner === "admin" ? admin : member;
    const buffer = await createPdf(demo.lines);
    const id = crypto.randomUUID();
    const storageKey = `${id}/${demo.filename}`;
    await putObject(storageKey, buffer, "application/pdf");

    const text = cleanText(demo.lines.join("\n"));
    const analysis = await analyzeDocument(text, demo.filename);
    const createdAt = new Date(Date.now() - demo.daysAgo * 24 * 60 * 60 * 1000);

    await prisma.document.create({
      data: {
        id,
        ownerId: owner.id,
        filename: demo.filename,
        mimeType: "application/pdf",
        size: buffer.length,
        storageKey,
        status: "ready",
        text,
        summary: analysis.summary,
        docType: analysis.docType,
        fieldsJson: JSON.stringify(analysis.fields),
        fieldsMetaJson: JSON.stringify(analysis.fieldMeta),
        lineItemsJson: JSON.stringify(analysis.lineItems),
        issuesJson: JSON.stringify(analysis.issues),
        reviewStatus: analysis.reviewStatus,
        pages: 1,
        pagesTotal: 1,
        pagesProcessed: 1,
        createdAt,
      },
    });

    await prisma.activity.create({
      data: {
        documentId: id,
        userId: owner.id,
        type: "uploaded",
        meta: JSON.stringify({ filename: demo.filename, size: buffer.length }),
        createdAt: new Date(createdAt.getTime() - 4 * 60 * 1000),
      },
    });
    await prisma.activity.create({
      data: {
        documentId: id,
        userId: owner.id,
        type: "processed",
        meta: JSON.stringify({ method: "text", provider: analysis.provider, pages: 1 }),
        createdAt,
      },
    });
    await prisma.activity.create({
      data: {
        documentId: id,
        userId: owner.id,
        type: "viewed",
        createdAt: new Date(createdAt.getTime() + 60 * 1000),
      },
    });

    let insertedQuestions = 0;
    for (const [index, question] of (demo.questions ?? []).entries()) {
      const result = await answerQuestion(question, text, analysis.fields, 1);
      const askedAt = new Date(createdAt.getTime() + (index + 1) * 60 * 60 * 1000);
      await prisma.question.create({
        data: {
          documentId: id,
          userId: owner.id,
          question,
          answer: result.answer,
          provider: result.provider,
          citationsJson: JSON.stringify(result.citations),
          createdAt: askedAt,
        },
      });
      await prisma.activity.create({
        data: {
          documentId: id,
          userId: owner.id,
          type: "asked",
          meta: JSON.stringify({ question }),
          createdAt: askedAt,
        },
      });
      insertedQuestions += 1;
    }

    if (demo.exported) {
      await prisma.activity.create({
        data: {
          documentId: id,
          userId: admin.id,
          type: "exported",
          meta: JSON.stringify({ format: "csv" }),
          createdAt: new Date(createdAt.getTime() + 2 * 60 * 60 * 1000),
        },
      });
    }

    console.log(
      `  ${demo.filename} → ${analysis.docType}, ${Object.keys(analysis.fields).length} fields, ${insertedQuestions} Q&A (owner: ${owner.email})`
    );
  }

  console.log("\nDemo workspace ready.");
  console.log("  Admin   admin@docintel.local / Admin12345!");
  console.log("  Member  alex@docintel.local / Member12345!");
  console.log("  Change these passwords before using a real deployment.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
