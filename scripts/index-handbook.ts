import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import { createHash } from "node:crypto";
import * as fs from "node:fs/promises";
import path from "node:path";
import { getHandbookFiles } from "@/scripts/handbook-files";
import { renderHandbookPages } from "@/scripts/render-handbook";

const root = process.cwd();
const envPath = path.join(root, ".env.local");
dotenv.config({ path: envPath });

async function setLocalEnv(name: string, value: string) {
  let contents = "";
  try { contents = await fs.readFile(envPath, "utf8"); } catch { /* Created from .env.example later. */ }
  const lines = contents.split(/\r?\n/);
  const pattern = new RegExp(`^\\s*${name}\\s*=`);
  const index = lines.findIndex((line) => pattern.test(line));
  if (index >= 0) lines[index] = `${name}=${value}`;
  else lines.push(`${name}=${value}`);
  await fs.writeFile(envPath, `${lines.filter((line, lineIndex) => lineIndex < lines.length - 1 || line).join("\n").replace(/\n*$/, "\n")}`, "utf8");
  process.env[name] = value;
}

async function listDocuments(ai: GoogleGenAI, storeName: string) {
  const documents = [];
  const listing = await ai.fileSearchStores.documents.list({ parent: storeName });
  for await (const document of listing) documents.push(document);
  return documents;
}

async function main() {
  const handbooks = await getHandbookFiles();
  await renderHandbookPages();
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY is missing from .env.local.");

  const ai = new GoogleGenAI({ apiKey });
  let storeName = process.env.GEMINI_FILE_SEARCH_STORE?.trim();
  if (!storeName) {
    const store = await ai.fileSearchStores.create({
      config: { displayName: "zo-camp-handbook", embeddingModel: "models/gemini-embedding-2" },
    });
    if (!store.name) throw new Error("Gemini created a File Search store without returning its name.");
    storeName = store.name;
    await setLocalEnv("GEMINI_FILE_SEARCH_STORE", storeName);
  }

  const hash = createHash("sha256");
  for (const file of handbooks) {
    hash.update(path.relative(root, file.path));
    hash.update(await fs.readFile(file.path));
  }
  const sourceHash = hash.digest("hex");
  const manifestPath = path.join(root, ".handbook-index.json");
  let previousNames: string[] = [];
  try {
    const manifest = JSON.parse(await fs.readFile(manifestPath, "utf8")) as {
      storeName?: string; sourceHash?: string; documentNames?: string[];
    };
    previousNames = manifest.documentNames ?? [];
    if (manifest.storeName === storeName && manifest.sourceHash === sourceHash) {
      console.log("Handbook content is already indexed; page previews were refreshed.");
      return;
    }
  } catch { /* Index the first handbook files. */ }

  const displayNames = handbooks.map((file) => file.name);
  const replaceNames = new Set([...displayNames, ...previousNames]);
  for (const document of await listDocuments(ai, storeName)) {
    if (document.displayName && replaceNames.has(document.displayName) && document.name) {
      await ai.fileSearchStores.documents.delete({ name: document.name, config: { force: true } });
    }
  }

  for (const file of handbooks) {
    console.log(`Uploading ${file.name} to Gemini File Search...`);
    const mimeType = file.extension === ".pdf" ? "application/pdf" : "text/plain";
    const operation = await ai.fileSearchStores.uploadToFileSearchStore({
      fileSearchStoreName: storeName,
      file: file.path,
      config: { displayName: file.name, mimeType },
    });
    if (operation.error) throw new Error(`Gemini could not start indexing ${file.name}.`);
  }

  const deadline = Date.now() + 5 * 60 * 1000;
  while (Date.now() < deadline) {
    const documents = await listDocuments(ai, storeName);
    const allActive = handbooks.every((file) => documents.some(
      (document) => document.displayName === file.name && document.state === "STATE_ACTIVE",
    ));
    if (allActive) {
      await fs.writeFile(manifestPath, JSON.stringify({ storeName, sourceHash, documentNames: displayNames }, null, 2), "utf8");
      console.log(`Indexed ${handbooks.length} handbook file(s); PDF page previews are ready.`);
      console.log("Copy GEMINI_FILE_SEARCH_STORE into the Vercel project environment variables.");
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error("Gemini did not finish indexing the handbook files within five minutes.");
}

main().catch((error: unknown) => {
  console.error("Handbook indexing failed.", error instanceof Error ? error.message : "Unknown error");
  process.exitCode = 1;
});
