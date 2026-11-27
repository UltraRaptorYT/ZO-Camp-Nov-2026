import path from "node:path";

export function handbookFileSlug(fileName: string): string {
  const withoutExtension = path.basename(fileName, path.extname(fileName));
  return withoutExtension
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "handbook";
}
