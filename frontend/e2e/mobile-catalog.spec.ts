import { expect, test } from "@playwright/test";

test.describe("STEFANI public catalog without an account", () => {
  test.use({ viewport: { width: 432, height: 768 } });

  test("opens artist, album, playlist and mix cards without asking for an account", async ({ page }) => {
    const cards = [
      { title: "Artista Público", listId: "", videoId: "", artistId: "artist-public", subtitle: "Artista", kind: "artist" },
      { title: "Álbum Público", listId: "album-public", videoId: "", artistId: "", subtitle: "Álbum", kind: "album" },
      { title: "Playlist Pública", listId: "playlist-public", videoId: "", artistId: "", subtitle: "Lista", kind: "playlist" },
      { title: "Mix Público", listId: "RDAMVMpublic", videoId: "", artistId: "", subtitle: "Mix", kind: "mix" },
    ];
    await page.route("**/wails/runtime", (route) => {
      const req = route.request();
      const args = req.method() === "POST" ? req.postDataJSON()?.args : null;
      if (args?.methodID === 2874917745) {
        return route.fulfill({
          json: [{ title: "Catálogo público", items: cards.map(({ kind: _kind, ...card }) => ({ ...card, cover: "" })) }],
        });
      }
      if (args?.methodID === 3916917430) {
        const id = args.args?.[0];
        const found = cards.find((card) => card.listId === id || card.artistId === id);
        if (!found) return route.fulfill({ status: 422, body: "no se pudo abrir esta colección" });
        return route.fulfill({
          json: {
            id, title: found.title, kind: found.kind, subtitle: found.subtitle,
            artist: "", artistId: "", cover: "", meta: "", tracks: [], shelves: [],
          },
        });
      }
      return route.continue();
    });

    for (const card of cards) {
      await page.goto("/?mobile=1");
      await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Abrir " + card.title, exact: true }).click();
      await expect(page.locator(".collection-title")).toHaveText(card.title);
      await expect(page.getByText(/solo está disponible en Windows/i)).toHaveCount(0);
      await expect(page.getByText(/cuenta de YouTube/i)).toHaveCount(0);
    }
  });

  test("shows a comprehensible public error without account copy", async ({ page }) => {
    await page.route("**/wails/runtime", (route) => {
      const req = route.request();
      const args = req.method() === "POST" ? req.postDataJSON()?.args : null;
      if (args?.methodID === 2874917745) {
        return route.fulfill({ json: [{ title: "Catálogo público", items: [
          { title: "Colección privada", subtitle: "Lista", artist: "", cover: "", videoId: "", listId: "private-list", artistId: "" },
        ] }] });
      }
      if (args?.methodID === 3916917430) return route.fulfill({ status: 422, body: "no se pudo abrir esta colección" });
      return route.continue();
    });
    await page.goto("/?mobile=1");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Abrir Colección privada", exact: true }).click();
    await expect(page.getByText("No se pudo abrir", { exact: true })).toBeVisible();
    await expect(page.getByText(/No encontramos esta colección o no está disponible/)).toBeVisible();
    await expect(page.getByText(/cuenta de YouTube/i)).toHaveCount(0);
  });
});
