import { createHash } from "node:crypto";
import { getCache } from "@vercel/functions";

const processedUpdates = getCache({
  namespace: "telegram-update-dedup-v1",
  keyHashFunction: (key) => createHash("sha256").update(key).digest("hex"),
});

// Local fallback also prevents duplicate concurrent deliveries in one process.
const seenLocally = new Map<string, number>();

export async function claimTelegramUpdate(updateId: number): Promise<boolean> {
  const key = String(updateId);
  const localExpiry = Date.now() - 48 * 60 * 60 * 1000;
  for (const [seenId, seenAt] of seenLocally) {
    if (seenAt < localExpiry) seenLocally.delete(seenId);
  }
  if (seenLocally.has(key)) return false;
  seenLocally.set(key, Date.now());
  if (seenLocally.size > 5000) {
    const oldest = seenLocally.keys().next().value;
    if (oldest) seenLocally.delete(oldest);
  }

  try {
    if (await processedUpdates.get(key)) return false;
    await processedUpdates.set(key, true, {
      name: "telegram-update",
      ttl: 48 * 60 * 60,
    });
  } catch {
    // Continue processing if Vercel Runtime Cache is unavailable.
  }
  return true;
}
