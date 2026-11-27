import { timingSafeEqual } from "node:crypto";
import { answerFromHandbook } from "@/lib/answer";
import { requiredEnv } from "@/lib/config";
import {
  answerCallbackQuery,
  sendMenuText,
  sendPageImage,
  sendText,
  sendTyping,
  type InlineKeyboard,
} from "@/lib/telegram";

export const runtime = "nodejs";
export const maxDuration = 60;

type TelegramChat = { id: number; type: string };
type TelegramMessage = {
  text?: string;
  chat?: TelegramChat;
  reply_to_message?: { text?: string; caption?: string; from?: { is_bot?: boolean } };
};
type TelegramCallbackQuery = {
  id: string;
  data?: string;
  message?: TelegramMessage;
};
type TelegramUpdate = {
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
};

function downloadHandbookUrl(): string {
  return new URL("/ZO%20Nov%2726%20Camp%20Handbook.pdf", requiredEnv("APP_URL")).toString();
}

function menuKeyboard(): InlineKeyboard {
  return { inline_keyboard: [
    [
      { text: "Station 1 - Wizarding Race", callback_data: "question:station1" },
      { text: "Station 2 - Potions Lab", callback_data: "question:station2" },
    ],
    [
      { text: "Station 3 - Owl Post", callback_data: "question:station3" },
      { text: "Station 4 - Chamber", callback_data: "question:station4" },
    ],
    [{ text: "Ask your own question", callback_data: "menu:ask" }],
    [{ text: "Who's in my group?", callback_data: "menu:group" }],
    [{ text: "Download handbook PDF", url: downloadHandbookUrl() }],
  ] };
}

function answerKeyboard(): InlineKeyboard {
  return { inline_keyboard: [[
    { text: "Choose a station", callback_data: "menu:stations" },
    { text: "Ask a question", callback_data: "menu:ask" },
  ], [{ text: "Find my group", callback_data: "menu:group" }], [{ text: "Download handbook PDF", url: downloadHandbookUrl() }]] };
}

function groupKeyboard(): InlineKeyboard {
  return { inline_keyboard: [
    [
      { text: "Group 1 - Gryffindor", callback_data: "group:1" },
      { text: "Group 2 - Slytherin", callback_data: "group:2" },
    ],
    [
      { text: "Group 3 - Hufflepuff", callback_data: "group:3" },
      { text: "Group 4 - Ravenclaw", callback_data: "group:4" },
    ],
    [{ text: "Find me by name", callback_data: "group:byname" }],
    [{ text: "Download handbook PDF", url: downloadHandbookUrl() }],
  ] };
}

const groupClarification = "Reply with your name exactly as it appears in the handbook, or reply with your group number (1-4). I can then look up your roster.";

function secretMatches(expected: string, received: string | null): boolean {
  if (!received) return false;
  const expectedBytes = Buffer.from(expected);
  const receivedBytes = Buffer.from(received);
  return expectedBytes.length === receivedBytes.length && timingSafeEqual(expectedBytes, receivedBytes);
}

function isCommand(text: string, name: string): boolean {
  return new RegExp(`^/${name}(?:@[^\\s]+)?(?:\\s|$)`, "i").test(text.trim());
}

function isGreeting(text: string): boolean {
  return /^(?:hi|hello|hey|hiya|good morning|good afternoon|good evening)[!.\s]*$/i.test(text.trim());
}

async function sendStationMenu(chatId: number): Promise<void> {
  await sendMenuText(chatId, "Choose a station, or type any question about the handbook:", menuKeyboard());
}

async function answerQuestion(chatId: number, question: string, previousAnswer?: string): Promise<void> {
  await sendTyping(chatId).catch(() => undefined);
  const answer = await answerFromHandbook(question.slice(0, 2000), previousAnswer);
  await sendMenuText(chatId, answer.text.slice(0, 3900), answerKeyboard());
  for (const citation of answer.citations) {
    if (!citation.pageNumber) continue;
    await sendPageImage(chatId, citation.fileName, citation.pageNumber, `${citation.fileName} - PDF page ${citation.pageNumber}`)
      .catch(() => sendText(chatId, `I found PDF page ${citation.pageNumber}, but could not send its preview.`));
  }
}

export async function POST(request: Request) {
  let expectedSecret: string;
  try {
    expectedSecret = requiredEnv("TELEGRAM_WEBHOOK_SECRET");
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }

  if (!secretMatches(expectedSecret, request.headers.get("x-telegram-bot-api-secret-token"))) {
    return Response.json({ ok: false }, { status: 401 });
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
  }

  const callback = update.callback_query;
  if (callback) {
    const chat = callback.message?.chat;
    if (!chat || chat.type !== "private") {
      await answerCallbackQuery(callback.id).catch(() => undefined);
      return Response.json({ ok: true });
    }

    await answerCallbackQuery(callback.id);
    if (callback.data === "menu:stations") {
      await sendStationMenu(chat.id);
    } else if (callback.data === "menu:group") {
      await sendMenuText(chat.id, "The handbook has four group rosters. Choose your group, or tap 'Find me by name' if you are not sure.", groupKeyboard());
    } else if (callback.data === "menu:ask") {
      await sendText(chat.id, "Type your question about the camp handbook. For a follow-up, reply to one of my answers.");
    } else if (callback.data === "group:byname") {
      await sendText(chat.id, groupClarification);
    } else if (callback.data?.startsWith("group:")) {
      const groupNumber = callback.data.slice("group:".length);
      if (/^[1-4]$/.test(groupNumber)) {
        try {
          await answerQuestion(chat.id, `Who is in group ${groupNumber}?`);
        } catch {
          await sendText(chat.id, "Sorry, I could not search the handbook just now. Please try again shortly.");
        }
      }
    } else if (callback.data?.startsWith("question:")) {
      const questions: Record<string, string> = {
        station1: "How do I play station 1?",
        station2: "How do I play station 2?",
        station3: "How do I play station 3?",
        station4: "How do I play station 4?",
      };
      const question = questions[callback.data.slice("question:".length)];
      if (question) {
        try {
          await answerQuestion(chat.id, question);
        } catch {
          await sendText(chat.id, "Sorry, I could not search the handbook just now. Please try again shortly.");
        }
      }
    }
    return Response.json({ ok: true });
  }

  const message = update.message;
  const chat = message?.chat;
  const text = message?.text?.trim();
  if (!chat || chat.type !== "private" || !text) return Response.json({ ok: true });

  if (isCommand(text, "start") || isCommand(text, "help") || isGreeting(text)) {
    await sendMenuText(chat.id, "Hello! This is the ZO Camp 2026 Nov Telegram bot. I can help you find information in the camp handbook. Tap a station, look up your group, or ask your own question.", menuKeyboard());
    return Response.json({ ok: true });
  }

  const question = text.replace(/^\/[a-z0-9_]+(?:@[^\s]+)?\s*/i, "").trim();
  if (!question) {
    await sendStationMenu(chat.id);
    return Response.json({ ok: true });
  }

  try {
    const previousAnswer = message.reply_to_message?.from?.is_bot
      ? (message.reply_to_message.text ?? message.reply_to_message.caption)
      : undefined;
    await answerQuestion(chat.id, question, previousAnswer);
  } catch {
    await sendText(chat.id, "Sorry, I could not search the handbook just now. Please try again shortly.");
  }

  return Response.json({ ok: true });
}
