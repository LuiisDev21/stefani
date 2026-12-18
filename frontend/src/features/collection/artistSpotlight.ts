import type { Collection } from "../../lib/types";

// YouTube's official artist channel and the corresponding YouTube Music artist
// record. Use catalog IDs, never a name match that could decorate a tribute page.
const LADY_GAGA_IDS = new Set([
  "UCNL1ZadSjHpjm4q9j2sVtOA",
  "UCGKXb1syicud01CJOOFRykg",
]);

export function isLadyGagaProfile(collection: Pick<Collection, "kind" | "id">): boolean {
  return collection.kind === "artist" && LADY_GAGA_IDS.has(collection.id);
}
