import dotenv from "dotenv";
import path from "node:path";

dotenv.config({ path: path.join(process.cwd(), ".env.local") });

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is missing from .env.local.`);
  return value;
}

async function main() {
  const token = required("TELEGRAM_TOKEN");
  const secret = required("TELEGRAM_WEBHOOK_SECRET");
  const baseUrl = new URL(required("APP_URL"));
  const webhookUrl = new URL("/api/telegram/webhook", baseUrl).toString();

  const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      url: webhookUrl,
      secret_token: secret,
      allowed_updates: ["message", "callback_query"],
      drop_pending_updates: false,
    }),
  });

  const result = (await response.json().catch(() => null)) as { ok?: boolean } | null;
  if (!response.ok || !result?.ok) throw new Error(`Telegram rejected webhook setup (${response.status}).`);
  console.log(`Telegram webhook registered at ${webhookUrl}`);
}

main().catch((error: unknown) => {
  console.error("Webhook setup failed.", error instanceof Error ? error.message : "Unknown error");
  process.exitCode = 1;
});
