import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { answerFromHandbook } from "@/lib/answer";
import { requiredEnv } from "@/lib/config";
import { claimTelegramUpdate } from "@/lib/telegram-update-dedup";
import {
  answerCallbackQuery,
  sendDocument,
  sendMenuText,
  sendPageImage,
  sendPlainText,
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
  from?: { id: number; first_name?: string; last_name?: string; username?: string };
  reply_to_message?: { text?: string; caption?: string; from?: { is_bot?: boolean } };
};
type TelegramCallbackQuery = {
  id: string;
  data?: string;
  from?: { id: number; first_name?: string; last_name?: string; username?: string };
  message?: TelegramMessage;
};
type TelegramUpdate = {
  update_id?: number;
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
    [{ text: "Break down camp timings", callback_data: "menu:schedule" }],
    [{ text: "Download handbook PDF", callback_data: "download:handbook" }],
  ] };
}

function answerKeyboard(): InlineKeyboard {
  return { inline_keyboard: [[
    { text: "Choose a station", callback_data: "menu:stations" },
    { text: "Ask a question", callback_data: "menu:ask" },
  ], [{ text: "Find my group", callback_data: "menu:group" }, { text: "Camp timings", callback_data: "menu:schedule" }], [{ text: "Download handbook PDF", callback_data: "download:handbook" }]] };
}

function scheduleKeyboard(): InlineKeyboard {
  return { inline_keyboard: [
    [{ text: "Full schedule", callback_data: "schedule:full" }],
    [
      { text: "Day 1 - 27 Nov", callback_data: "schedule:day1" },
      { text: "Day 2 - 28 Nov", callback_data: "schedule:day2" },
      { text: "Day 3 - 29 Nov", callback_data: "schedule:day3" },
    ],
    [{ text: "Choose a station", callback_data: "menu:stations" }],
    [{ text: "Download handbook PDF", callback_data: "download:handbook" }],
  ] };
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
    [{ text: "Download handbook PDF", callback_data: "download:handbook" }],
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

function splitTelegramText(text: string, maxLength = 3600): string[] {
  const chunks: string[] = [];
  let current = "";
  for (const line of text.split("\n")) {
    if (line.length > maxLength) {
      if (current) chunks.push(current);
      current = "";
      for (let offset = 0; offset < line.length; offset += maxLength) {
        chunks.push(line.slice(offset, offset + maxLength));
      }
      continue;
    }
    const next = current ? `${current}\n${line}` : line;
    if (next.length > maxLength) {
      chunks.push(current);
      current = line;
    } else {
      current = next;
    }
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [""];
}

function logIncomingMessage(message: TelegramMessage, chatId: number, text: string): void {
  const configuredAdminChatId = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim();
  if (!configuredAdminChatId || !/^-?\d+$/.test(configuredAdminChatId)) return;

  const adminChatId = Number(configuredAdminChatId);
  if (!Number.isSafeInteger(adminChatId)) return;

  const sender = message.from;
  const name = [sender?.first_name, sender?.last_name].filter(Boolean).join(" ") || "Unknown name";
  const username = sender?.username ? `@${sender.username}` : "no username";
  const timestamp = new Intl.DateTimeFormat("en-SG", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "Asia/Singapore",
  }).format(new Date());
  const logMessage = [
    "Incoming bot message",
    `Time (Singapore): ${timestamp}`,
    `From: ${name} (${username})`,
    `Telegram user ID: ${sender?.id ?? chatId}`,
    `Chat ID: ${chatId}`,
    "Message:",
    text,
  ].join("\n");
  const chunks = splitTelegramText(logMessage, 3500);

  after(async () => {
    for (const chunk of chunks) {
      await sendPlainText(adminChatId, chunk).catch(() => undefined);
    }
  });
}

function buttonLabel(data: string | undefined): string {
  if (!data) return "Unknown button";
  const labels: Record<string, string> = {
    "menu:stations": "Choose a station",
    "menu:ask": "Ask your own question",
    "menu:group": "Who's in my group?",
    "menu:schedule": "Break down camp timings",
    "group:byname": "Find me by name",
    "schedule:full": "Full schedule",
    "schedule:day1": "Day 1 schedule",
    "schedule:day2": "Day 2 schedule",
    "schedule:day3": "Day 3 schedule",
    "question:station1": "Station 1 - Wizarding Race",
    "question:station2": "Station 2 - Potions Lab",
    "question:station3": "Station 3 - Owl Post",
    "question:station4": "Station 4 - Chamber",
    "download:handbook": "Download handbook PDF",
  };
  if (labels[data]) return labels[data];
  if (/^group:[1-4]$/.test(data)) return `Group ${data.slice(-1)}`;
  return data.slice(0, 100);
}

function logButtonPress(callback: TelegramCallbackQuery, chatId: number): void {
  const configuredAdminChatId = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim();
  if (!configuredAdminChatId || !/^-?\d+$/.test(configuredAdminChatId)) return;

  const adminChatId = Number(configuredAdminChatId);
  if (!Number.isSafeInteger(adminChatId)) return;

  const sender = callback.from;
  const name = [sender?.first_name, sender?.last_name].filter(Boolean).join(" ") || "Unknown name";
  const username = sender?.username ? `@${sender.username}` : "no username";
  const timestamp = new Intl.DateTimeFormat("en-SG", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "Asia/Singapore",
  }).format(new Date());
  const entry = [
    "Telegram button press",
    `Time (Singapore): ${timestamp}`,
    `From: ${name} (${username})`,
    `Telegram user ID: ${sender?.id ?? chatId}`,
    `Chat ID: ${chatId}`,
    `Button: ${buttonLabel(callback.data)}`,
  ].join("\n");

  after(() => sendPlainText(adminChatId, entry).catch(() => undefined));
}

async function answerQuestion(chatId: number, question: string, previousAnswer?: string): Promise<void> {
  // Telegram's typing indicator and Gemini's retrieval can run together. Waiting
  // for sendChatAction first added a full network round trip to every question.
  void sendTyping(chatId).catch(() => undefined);
  const answer = await answerFromHandbook(question.slice(0, 2000), previousAnswer);
  const answerChunks = splitTelegramText(answer.text);
  for (const chunk of answerChunks.slice(0, -1)) await sendText(chatId, chunk);
  await sendMenuText(chatId, answerChunks.at(-1) ?? answer.text, answerKeyboard());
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

  if (typeof update.update_id === "number" && !await claimTelegramUpdate(update.update_id)) {
    return Response.json({ ok: true, duplicate: true });
  }

  const callback = update.callback_query;
  if (callback) {
    const chat = callback.message?.chat;
    if (!chat || chat.type !== "private") {
      await answerCallbackQuery(callback.id).catch(() => undefined);
      return Response.json({ ok: true });
    }

    logButtonPress(callback, chat.id);
    await answerCallbackQuery(callback.id);
    if (callback.data === "download:handbook") {
      try {
        await sendDocument(chat.id, downloadHandbookUrl(), "ZO Nov'26 Camp Handbook PDF");
      } catch {
        await sendText(chat.id, `Download the handbook PDF: ${downloadHandbookUrl()}`);
      }
    } else if (callback.data === "menu:stations") {
      await sendStationMenu(chat.id);
    } else if (callback.data === "menu:group") {
      await sendMenuText(chat.id, "The handbook has four group rosters. Choose your group, or tap 'Find me by name' if you are not sure.", groupKeyboard());
    } else if (callback.data === "menu:schedule") {
      await sendMenuText(chat.id, "Choose a schedule breakdown:", scheduleKeyboard());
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
    } else if (callback.data?.startsWith("schedule:")) {
      const day = callback.data.slice("schedule:".length);
      const scheduleQuestions: Record<string, string> = {
        full: "Break down the full camp schedule timings.",
        day1: "Break down the camp schedule timings for Day 1.",
        day2: "Break down the camp schedule timings for Day 2.",
        day3: "Break down the camp schedule timings for Day 3.",
      };
      const question = scheduleQuestions[day];
      if (question) {
        try {
          await answerQuestion(chat.id, question);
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

  logIncomingMessage(message, chat.id, text);

  if (isCommand(text, "id")) {
    await sendText(chat.id, `Your Telegram user/chat ID is ${chat.id}. Set this as TELEGRAM_ADMIN_CHAT_ID to receive private message logs.`);
    return Response.json({ ok: true });
  }

  if (isCommand(text, "start") || isCommand(text, "help") || isGreeting(text)) {
    await sendMenuText(chat.id, "Hello! This is the ZO Camp 2026 Nov Telegram bot. I can help you find information in the camp handbook. Tap a station, look up your group, break down the camp timings, or ask your own question.", menuKeyboard());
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
