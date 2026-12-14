import { execSync } from "node:child_process";

const url = process.env.DATABASE_URL || "";
const schema = url.startsWith("postgres") ? "prisma/schema.postgres.prisma" : "prisma/schema.prisma";
console.log(`[prisma] generating client from ${schema}`);
execSync(`npx prisma generate --schema ${schema}`, { stdio: "inherit" });
