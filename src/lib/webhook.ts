import crypto from "node:crypto";

export async function fireWebhook(event: string, data: Record<string, unknown>) {
  const url = process.env.WEBHOOK_URL;
  if (!url) return;
  const body = JSON.stringify({ event, timestamp: new Date().toISOString(), data });
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.WEBHOOK_SECRET) {
    headers["X-DocIntel-Signature"] = crypto
      .createHmac("sha256", process.env.WEBHOOK_SECRET)
      .update(body)
      .digest("hex");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    await fetch(url, { method: "POST", headers, body, signal: controller.signal });
  } catch (error) {
    console.error("[webhook] delivery failed:", error);
  } finally {
    clearTimeout(timer);
  }
}
