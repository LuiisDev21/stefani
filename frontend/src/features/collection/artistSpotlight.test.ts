import { describe, expect, it } from "vitest";
import { isLadyGagaProfile } from "./artistSpotlight";

describe("Lady Gaga artist spotlight", () => {
  it("recognizes both artist catalog routes", () => {
    expect(isLadyGagaProfile({ kind: "artist", id: "UCNL1ZadSjHpjm4q9j2sVtOA" })).toBe(true);
    expect(isLadyGagaProfile({ kind: "artist", id: "UCGKXb1syicud01CJOOFRykg" })).toBe(true);
  });
  it("does not use a display name, an album, or a playlist as identity", () => {
    expect(isLadyGagaProfile({ kind: "artist", id: "unrelated-artist-id" })).toBe(false);
    expect(isLadyGagaProfile({ kind: "album", id: "UCNL1ZadSjHpjm4q9j2sVtOA" })).toBe(false);
    expect(isLadyGagaProfile({ kind: "playlist", id: "UCGKXb1syicud01CJOOFRykg" })).toBe(false);
  });
});
