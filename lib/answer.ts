import { createHash } from "node:crypto";
import { after } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { cacheAnswer, getCachedAnswer } from "@/lib/answer-cache";
import { requiredEnv } from "@/lib/config";
import { answerWithGroupRoster } from "@/lib/group-rosters";
import { handbookFileSlug } from "@/lib/handbook-files";
import { mapHandbookQuestion } from "@/lib/question-mapping";
import { HANDBOOK_CONTENT_VERSION, HANDBOOK_PDF_PAGE_COUNTS } from "@/lib/handbook-pages.generated";

const NO_EVIDENCE = "I couldn't find reliable support for that in the camp handbook. Try asking about a specific station, activity, or camp procedure.";

export type HandbookCitation = { fileName: string; pageNumber?: number };
export type HandbookAnswer = { text: string; citations: HandbookCitation[] };

type CitationAnnotation = { type?: string; page_number?: number; file_name?: string };
type TextBlock = { type?: string; text?: string; annotations?: CitationAnnotation[] };
type OutputStep = { type?: string; content?: TextBlock[] };

function getClient() {
  return new GoogleGenAI({ apiKey: requiredEnv("GEMINI_API_KEY") });
}

export async function answerFromHandbook(question: string, previousAnswer?: string): Promise<HandbookAnswer> {
  const startedAt = performance.now();
  const mapping = mapHandbookQuestion(question, previousAnswer);
  if (mapping?.clarification) return { text: mapping.clarification, citations: [] };

  const storeName = requiredEnv("GEMINI_FILE_SEARCH_STORE");
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
  const normalizedQuestion = mapping?.cacheKey
    ?? question.toLocaleLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const previousAnswerHash = previousAnswer
    ? createHash("sha256").update(previousAnswer).digest("hex")
    : "no-follow-up-context";
  // Keep cache entries reusable across deploys; store/model/handbook revisions
  // still invalidate them when the source of an answer changes.
  const cacheKey = JSON.stringify([storeName, model, HANDBOOK_CONTENT_VERSION, normalizedQuestion, previousAnswerHash]);
  const cacheStartedAt = performance.now();
  const cachedAnswer = await getCachedAnswer(cacheKey);
  const cacheReadMs = Math.round(performance.now() - cacheStartedAt);
  if (cachedAnswer) {
    console.info("handbook_answer_latency", {
      cache: "hit",
      cacheReadMs,
      totalMs: Math.round(performance.now() - startedAt),
    });
    return cachedAnswer;
  }

  if (mapping?.groupNumber) {
    const rosterAnswer = answerWithGroupRoster(mapping.groupNumber);
    if (rosterAnswer) {
      after(() => cacheAnswer(cacheKey, rosterAnswer));
      return rosterAnswer;
    }
  }
  if (mapping?.cacheKey.startsWith("person-group-") && !mapping.groupNumber) {
    return { text: "I couldn't find that exact name in the handbook's group rosters. Check the spelling or use a full name.", citations: [] };
  }

  const priorContext = previousAnswer
    ? `The user replied to this previous handbook answer. Use it only to understand the follow-up:\n${previousAnswer.slice(0, 1800)}\n\n`
    : "";
  const mappedGuidance = mapping ? `\nHandbook-focused guidance: ${mapping.guidance}\n` : "";
  const questionToAnswer = mapping?.question ?? question;

  const geminiStartedAt = performance.now();
  const interaction = await getClient().interactions.create({
    model,
    input: `${priorContext}Answer the user's question using only the camp handbook retrieved by File Search. Be concise and practical. If the handbook does not support an answer, say so. Do not invent details or page numbers.${mappedGuidance}\n\nQuestion: ${questionToAnswer}`,
    tools: [{ type: "file_search", file_search_store_names: [storeName], top_k: 4 }],
  });
  const geminiMs = Math.round(performance.now() - geminiStartedAt);

  const steps = (interaction.steps ?? []) as OutputStep[];
  const textBlocks = steps
    .filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .filter((block) => block.type === "text");
  const answer = textBlocks.map((block) => block.text?.trim()).filter(Boolean).join("\n").trim();

  const citationAnnotations = textBlocks
    .flatMap((block) => block.annotations ?? [])
    .filter((annotation) => annotation.type === "file_citation" && annotation.file_name);
  const citations: HandbookCitation[] = [];
  for (const annotation of citationAnnotations) {
    const fileName = annotation.file_name!;
    const extension = fileName.slice(fileName.lastIndexOf(".")).toLowerCase();
    const pageNumber = annotation.page_number;
    const maxPage = HANDBOOK_PDF_PAGE_COUNTS[handbookFileSlug(fileName)];
    const validPdfPage = extension === ".pdf"
      && typeof pageNumber === "number"
      && Number.isInteger(pageNumber)
      && pageNumber > 0
      && pageNumber <= maxPage;

    if (extension === ".pdf" && !validPdfPage) continue;
    const citation: HandbookCitation = validPdfPage ? { fileName, pageNumber } : { fileName };
    if (!citations.some((item) => item.fileName === citation.fileName && item.pageNumber === citation.pageNumber)) {
      citations.push(citation);
    }
    if (citations.length === 3) break;
  }

  const result: HandbookAnswer = !answer || citations.length === 0
    ? { text: NO_EVIDENCE, citations: [] }
    : {
      text: `${answer}\n\nSource: ${citations.map(({ fileName, pageNumber }) =>
        pageNumber ? `${fileName}, PDF page ${pageNumber}` : fileName,
      ).join("; ")}.`,
      citations,
    };

  // Persist after the request response so the extra cache write doesn't sit in
  // front of the answer. Next keeps this work alive through the request lifecycle.
  after(() => cacheAnswer(cacheKey, result));
  console.info("handbook_answer_latency", {
    cache: "miss",
    cacheReadMs,
    geminiMs,
    totalMs: Math.round(performance.now() - startedAt),
  });
  return result;
}
