import assert from "node:assert/strict";
import test from "node:test";
import { answerWithGameStation } from "@/lib/game-stations";
import { mapHandbookQuestion } from "@/lib/question-mapping";
import { retrieveHandbookContext } from "@/lib/retrieval";
import { claimTelegramUpdate } from "@/lib/telegram-update-dedup";

const pageCases = [
  { question: "How does the treasure grid station score red tokens?", page: 32 },
  { question: "How do potion request cards work?", page: 35 },
  { question: "How does the instructor and deliveryman rotate at Owl Post?", page: 49 },
  { question: "How do the speakers help solvers decode symbols?", page: 54 },
  { question: "Who are the students in group 1 Gryffindor?", page: 7 },
  { question: "Break down the full camp schedule timings for 27-29 November 2026.", page: 1, file: "2026-nov-zo-camp-overview-schedule-v5.pdf" },
];

test("local hybrid retrieval finds handbook pages for representative questions", () => {
  for (const sample of pageCases) {
    const result = retrieveHandbookContext(sample.question);
    assert.ok(
      result.chunks.some((chunk) => chunk.pageNumber === sample.page && (!sample.file || chunk.fileName === sample.file)),
      `Expected PDF page ${sample.page} for: ${sample.question}; got ${result.chunks.map((chunk) => `${chunk.fileName}:${chunk.pageNumber}`).join(", ")}`,
    );
  }
});

test("irrelevant questions do not receive handbook snippets", () => {
  const result = retrieveHandbookContext("How do I rebuild a diesel forklift transmission?");
  assert.equal(result.chunks.length, 0);
});

test("station buttons map to verified answer pages without a File Search call", () => {
  const expectedPages = [32, 35, 49, 54];
  expectedPages.forEach((page, index) => {
    const number = String(index + 1);
    const mapping = mapHandbookQuestion(`How do I play station ${number}?`);
    assert.equal(mapping?.stationNumber, number);
    assert.equal(answerWithGameStation(number)?.citations[0]?.pageNumber, page);
  });
});

test("station timing questions stay eligible for schedule retrieval", () => {
  assert.equal(mapHandbookQuestion("What time does station 1 start?")?.stationNumber, undefined);
});

test("answer-key pages are excluded from local retrieval", () => {
  const result = retrieveHandbookContext("answer keys for potions ingredients");
  assert.ok(!result.chunks.some((chunk) => [48, 53, 57, 58, 59, 60].includes(chunk.pageNumber ?? -1)));
});

test("Telegram retries with the same update ID are ignored", async () => {
  const updateId = Math.floor(Math.random() * 1_000_000_000);
  assert.equal(await claimTelegramUpdate(updateId), true);
  assert.equal(await claimTelegramUpdate(updateId), false);
});
