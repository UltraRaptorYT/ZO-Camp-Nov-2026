import { requiredEnv } from "@/lib/config";
import { handbookFileSlug } from "@/lib/handbook-files";

type TelegramResult<T> = {
  ok: boolean;
  result?: T;
};

function telegramHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, "<i>$1</i>")
    .replace(/(^|\n)\s*[-*]\s+/g, "$1• ")
    .replace(/`([^`\n]+)`/g, "<code>$1</code>");
}

async function telegramCall<T>(method: string, payload: Record<string, unknown>): Promise<T> {
  const token = requiredEnv("TELEGRAM_TOKEN");
  let response: Response;

  try {
    response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      cache: "no-store",
    });
  } catch {
    throw new Error(`Telegram request failed: ${method}`);
  }

  const body = (await response.json().catch(() => null)) as TelegramResult<T> | null;
  if (!response.ok || !body?.ok || body.result === undefined) {
    throw new Error(`Telegram request failed: ${method} (${response.status})`);
  }
  return body.result;
}

export async function sendText(chatId: number, text: string): Promise<void> {
  await telegramCall("sendMessage", { chat_id: chatId, text: telegramHtml(text), parse_mode: "HTML" });
}

export async function sendPlainText(chatId: number, text: string): Promise<void> {
  await telegramCall("sendMessage", { chat_id: chatId, text });
}

export async function sendDocument(chatId: number, documentUrl: string, caption?: string): Promise<void> {
  await telegramCall("sendDocument", {
    chat_id: chatId,
    document: documentUrl,
    ...(caption ? { caption: telegramHtml(caption), parse_mode: "HTML" } : {}),
  });
}

export type InlineKeyboard = { inline_keyboard: Array<Array<{ text: string; callback_data?: string; url?: string }>> };

export async function sendMenuText(chatId: number, text: string, replyMarkup: InlineKeyboard): Promise<void> {
  await telegramCall("sendMessage", { chat_id: chatId, text: telegramHtml(text), parse_mode: "HTML", reply_markup: replyMarkup });
}

export async function answerCallbackQuery(callbackQueryId: string): Promise<void> {
  await telegramCall("answerCallbackQuery", { callback_query_id: callbackQueryId });
}

export async function sendTyping(chatId: number): Promise<void> {
  await telegramCall("sendChatAction", { chat_id: chatId, action: "typing" });
}

export async function sendPageImage(chatId: number, fileName: string, pageNumber: number, caption: string): Promise<void> {
  const pageName = `page-${String(pageNumber).padStart(4, "0")}.jpg`;
  const photo = new URL(`/handbook-pages/${handbookFileSlug(fileName)}/${pageName}`, requiredEnv("APP_URL")).toString();
  await telegramCall("sendPhoto", { chat_id: chatId, photo, caption: telegramHtml(caption), parse_mode: "HTML" });
}
