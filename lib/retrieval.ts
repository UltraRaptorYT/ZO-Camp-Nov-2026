import { HANDBOOK_SEARCH_INDEX, type HandbookSearchChunk } from "@/lib/handbook-search.generated";

export type RetrievedChunk = HandbookSearchChunk & {
  score: number;
  queryCoverage: number;
};

export type LocalRetrieval = {
  chunks: RetrievedChunk[];
  complex: boolean;
  candidateCount: number;
  queryCoverage: number;
};

const stopWords = new Set([
  "a", "an", "and", "are", "as", "at", "be", "can", "do", "does", "for", "from", "how", "i", "in", "is", "it",
  "me", "my", "of", "on", "or", "please", "the", "to", "was", "we", "what", "when", "where", "which", "who", "why", "with",
]);

function tokenize(value: string): string[] {
  return value.toLocaleLowerCase().normalize("NFKC").match(/[\p{L}\p{N}]+/gu)?.filter(
    (token) => token.length > 1 && !stopWords.has(token),
  ) ?? [];
}

function normalize(value: string): string {
  return value.toLocaleLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function reciprocalRankFusion(rankings: HandbookSearchChunk[][]): Map<HandbookSearchChunk, number> {
  const scores = new Map<HandbookSearchChunk, number>();
  for (const ranking of rankings) {
    ranking.forEach((chunk, index) => scores.set(chunk, (scores.get(chunk) ?? 0) + 1 / (60 + index + 1)));
  }
  return scores;
}

export function retrieveHandbookContext(question: string, previousAnswer?: string): LocalRetrieval {
  const query = previousAnswer ? `${question} ${previousAnswer.slice(0, 400)}` : question;
  const queryTokens = [...new Set(tokenize(query))];
  const complex = queryTokens.length >= 12 || /\b(compare|difference|differences|versus|vs|all|every|both|and|schedule|timetable|timesheet|full)\b/i.test(question);
  if (queryTokens.length === 0 || HANDBOOK_SEARCH_INDEX.length === 0) {
    return { chunks: [], complex, candidateCount: 0, queryCoverage: 0 };
  }

  const documents = HANDBOOK_SEARCH_INDEX.map((chunk) => ({
    chunk,
    tokens: tokenize(`${chunk.section} ${chunk.text}`),
    headingTokens: new Set(tokenize(chunk.section)),
  }));
  const averageLength = documents.reduce((sum, document) => sum + document.tokens.length, 0) / documents.length || 1;
  const documentFrequency = new Map<string, number>();
  for (const document of documents) {
    for (const token of new Set(document.tokens)) documentFrequency.set(token, (documentFrequency.get(token) ?? 0) + 1);
  }

  const bm25Ranked = documents.map((document) => {
    const frequencies = new Map<string, number>();
    for (const token of document.tokens) frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
    let score = 0;
    for (const token of queryTokens) {
      const frequency = frequencies.get(token) ?? 0;
      if (!frequency) continue;
      const df = documentFrequency.get(token) ?? 0;
      const inverseFrequency = Math.log(1 + (documents.length - df + 0.5) / (df + 0.5));
      score += inverseFrequency * (frequency * 2.2) / (frequency + 1.2 * (0.25 + 0.75 * document.tokens.length / averageLength));
    }
    const matched = queryTokens.filter((token) => frequencies.has(token)).length;
    const coverage = matched / queryTokens.length;
    return { ...document, score, coverage };
  }).sort((left, right) => right.score - left.score);

  const headingRanked = documents.map((document) => ({
    ...document,
    score: queryTokens.filter((token) => document.headingTokens.has(token)).length,
  })).filter((document) => document.score > 0).sort((left, right) => right.score - left.score);
  const fusedScores = reciprocalRankFusion([
    bm25Ranked.filter((document) => document.score > 0).map(({ chunk }) => chunk),
    headingRanked.map(({ chunk }) => chunk),
  ]);

  const normalizedQuery = normalize(question);
  const candidates = bm25Ranked
    .filter((document) => document.coverage >= 0.24 || document.score >= 1.4)
    .map((document) => ({
      ...document,
      score: fusedScores.get(document.chunk) ?? 0,
      exactPhrase: normalizedQuery.length > 8 && normalize(document.chunk.text).includes(normalizedQuery),
    }))
    .sort((left, right) => Number(right.exactPhrase) - Number(left.exactPhrase) || right.score - left.score);

  const selected: RetrievedChunk[] = [];
  const selectedPages = new Set<string>();
  const maxChunks = complex ? 6 : 4;
  const maxChars = complex ? 7500 : 4200;
  let charCount = 0;
  for (const candidate of candidates) {
    const pageKey = `${candidate.chunk.fileName}:${candidate.chunk.pageNumber ?? candidate.chunk.section}`;
    if (selectedPages.has(pageKey)) continue;
    const contentLimit = complex ? 4800 : 1400;
    const chunk: RetrievedChunk = {
      ...candidate.chunk,
      text: candidate.chunk.text.slice(0, contentLimit),
      score: Number(candidate.score.toFixed(5)),
      queryCoverage: Number(candidate.coverage.toFixed(2)),
    };
    if (charCount + chunk.text.length > maxChars) continue;
    selected.push(chunk);
    selectedPages.add(pageKey);
    charCount += chunk.text.length;
    if (selected.length >= maxChunks) break;
  }

  return {
    chunks: selected,
    complex,
    candidateCount: candidates.length,
    queryCoverage: selected[0]?.queryCoverage ?? 0,
  };
}
