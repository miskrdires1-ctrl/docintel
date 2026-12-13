FROM node:24-bookworm-slim AS deps
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL="file:../data/app.db"
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

FROM node:24-bookworm-slim AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL="file:../data/app.db"
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:24-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json next.config.ts ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY prisma ./prisma
COPY scripts ./scripts
RUN mkdir -p data/uploads data/tessdata
EXPOSE 3000
CMD ["sh", "-c", "npx prisma generate --schema prisma/schema.postgres.prisma && npx prisma db push --skip-generate --schema prisma/schema.postgres.prisma && npx next start -p ${PORT:-3000}"]
