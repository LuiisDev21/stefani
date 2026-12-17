import { describe, expect, it } from "vitest";
import { filterSections, SETTINGS_SECTIONS } from "./catalog";

describe("filterSections", () => {
  it("returns every section for an empty query", () => {
    expect(filterSections("")).toEqual(SETTINGS_SECTIONS);
    expect(filterSections("   ")).toEqual(SETTINGS_SECTIONS);
  });

  it("finds a section by one of its search terms", () => {
    expect(filterSections("clave").map((section) => section.id)).toEqual(["proveedor"]);
  });

  it("finds a section by its title, ignoring case", () => {
    expect(filterSections("TEMA").map((section) => section.id)).toEqual(["apariencia"]);
  });

  it("returns nothing when no title or term matches", () => {
    expect(filterSections("kolores")).toEqual([]);
  });

  it("keeps the catalog order when several sections match", () => {
    expect(filterSections("youtube").map((section) => section.id)).toEqual(["musica", "cuenta"]);
  });
});

it("finds a setting from unaccented words, in any order", () => {
  expect(filterSections("ingles pronunciacion").map((section) => section.id)).toEqual(["letras"]);
  expect(filterSections("copias xyz")).toEqual([]);
});
