import * as fs from "node:fs/promises";
import path from "node:path";
import { handbookFileSlug } from "@/lib/handbook-files";

export { handbookFileSlug } from "@/lib/handbook-files";

export type HandbookFile = {
  path: string;
  name: string;
  extension: ".pdf" | ".txt" | ".md";
};

const root = process.cwd();

async function walk(directory: string): Promise<string[]> {
  let entries;
  try {
    entries = await fs.readdir(directory, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }

  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(fullPath)));
    else if (entry.isFile()) files.push(fullPath);
  }
  return files;
}

export async function getHandbookFiles(): Promise<HandbookFile[]> {
  const publicFiles = await walk(path.join(root, "public"));
  const privateFiles = await walk(path.join(root, "handbook"));
  const candidates = [...publicFiles, ...privateFiles]
    .map((filePath) => ({
      path: filePath,
      name: path.basename(filePath),
      extension: path.extname(filePath).toLowerCase(),
    }))
    .filter((file): file is HandbookFile => [".pdf", ".txt", ".md"].includes(file.extension))
    .sort((left, right) => left.path.localeCompare(right.path));

  const names = new Set<string>();
  for (const file of candidates) {
    const slug = handbookFileSlug(file.name);
    if (candidates.some((other) => other !== file && handbookFileSlug(other.name) === slug)) {
      throw new Error(`Handbook filenames produce the same preview name: ${file.name}`);
    }
    if (names.has(file.name.toLowerCase())) {
      throw new Error(`Handbook filenames must be unique: ${file.name}`);
    }
    names.add(file.name.toLowerCase());
  }
  if (candidates.length === 0) throw new Error("Add at least one PDF, TXT, or Markdown file to public/ or handbook/.");
  return candidates;
}
