import { createHash } from "node:crypto";
import { getCache } from "@vercel/functions";
import type { HandbookAnswer } from "@/lib/answer";

const answerCache = getCache({
  namespace: "camp-handbook-answers-v1",
  keyHashFunction: (key) => createHash("sha256").update(key).digest("hex"),
});

function isHandbookAnswer(value: unknown): value is HandbookAnswer {
  if (!value || typeof value !== "object") return false;
  const answer = value as Partial<HandbookAnswer>;
  return typeof answer.text === "string"
    && Array.isArray(answer.citations)
    && answer.citations.every((citation) => citation
      && typeof citation.fileName === "string"
      && (citation.pageNumber === undefined || (Number.isInteger(citation.pageNumber) && citation.pageNumber > 0)));
}

export async function getCachedAnswer(key: string): Promise<HandbookAnswer | null> {
  try {
    const value = await answerCache.get(key);
    return isHandbookAnswer(value) ? value : null;
  } catch {
    return null;
  }
}

export async function cacheAnswer(key: string, answer: HandbookAnswer): Promise<void> {
  try {
    await answerCache.set(key, answer, {
      name: "handbook-answer",
      tags: ["camp-handbook-answers"],
      ttl: answer.citations.length > 0 ? 24 * 60 * 60 : 60 * 60,
    });
  } catch {
    // A cache failure should never prevent handbook answers.
  }
}
