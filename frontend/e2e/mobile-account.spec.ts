import { expect, test } from "@playwright/test";

const connectedAccount = {
  connected: true, name: "Luis", email: "luis@example.com", avatar: "",
  playlists: 1, locked: false, connecting: false, expired: false,
};
const accountPlaylist = { id: "pl-import", title: "Lista importada", subtitle: "1 canción", cover: "" };
const importedTrack = {
  id: "ytmusic:import1", provider: "ytmusic", providerId: "import1", title: "Importada",
  artist: "Artista", album: "", durationMs: 180000, artworkUrl: "", externalUrl: "",
  audioUrl: "/media/ytmusic:import1", playable: true, inLibrary: true, favorite: false,
  unavailable: false, note: "",
};
const importedPlaylist = {
  id: "pl-import", name: "Lista importada", description: "", artwork: "", coverSources: [],
  origin: "ytmusic", externalId: "pl-import", trackCount: 1, updatedAt: 0,
};

test.describe("STEFANI mobile account settings", () => {
  test.use({ viewport: { width: 432, height: 768 } });

  test("shows the optional Google account copy and connect action", async ({ page }) => {
    await page.goto("/?mobile=1");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: /^Cuenta/ }).click();
    await expect(page.getByRole("heading", { name: "Cuenta", exact: true })).toBeVisible();
    await expect(page.getByText("Opcional. Conéctala para ver tus playlists")).toBeVisible();
    await expect(page.getByRole("button", { name: "Conectar" })).toBeVisible();
  });

  test("shows the blocked login state without leaving the app stuck", async ({ page }) => {
    await page.route("**/wails/runtime", (route) => {
      const req = route.request();
      const args = req.method() === "POST" ? req.postDataJSON()?.args : null;
      if (args?.methodID === 514642179) {
        return route.fulfill({ json: { connected: false, name: "", email: "", avatar: "", playlists: 0, locked: false, connecting: false, expired: false, loginIssue: "blocked" } });
      }
      if (args?.methodID === 2835084772) return route.fulfill({ json: [] });
      return route.continue();
    });
    await page.goto("/?mobile=1");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: /^Cuenta/ }).click();
    await expect(page.getByRole("status")).toContainText("Google no permite iniciar sesión");
    await expect(page.getByRole("button", { name: "Conectar" })).toBeVisible();
  });

  test("opens the native bridge without calling Go ConnectAccount and clears cookies on sign-out", async ({ page }) => {
    let connected = false;
    let goConnectCalls = 0;
    let goSignOutCalls = 0;
    await page.route("**/wails/runtime", (route) => {
      const req = route.request();
      const args = req.method() === "POST" ? req.postDataJSON()?.args : null;
      if (args?.methodID === 514642179) return route.fulfill({ json: connected ? connectedAccount : { connected: false, name: "", email: "", avatar: "", playlists: 0, locked: false, connecting: false, expired: false } });
      if (args?.methodID === 2835084772) return route.fulfill({ json: connected ? [accountPlaylist] : [] });
      if (args?.methodID === 1643351491) { goConnectCalls += 1; return route.fulfill({ json: null }); }
      if (args?.methodID === 3563979396) { goSignOutCalls += 1; connected = false; return route.fulfill({ json: null }); }
      return route.continue();
    });
    await page.goto("/?mobile=1");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.evaluate(() => {
      const calls = { start: 0, clear: 0 };
      (window as unknown as { __accountBridge: typeof calls }).__accountBridge = calls;
      const wails = ((window as unknown as { wails?: Record<string, unknown> }).wails ?? {}) as Record<string, unknown>;
      wails.stefaniStartGoogleLogin = () => { calls.start += 1; };
      wails.stefaniClearGoogleSession = () => { calls.clear += 1; };
      (window as unknown as { wails: Record<string, unknown> }).wails = wails;
    });
    await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: /^Cuenta/ }).click();
    await page.getByRole("button", { name: "Conectar" }).click();
    await expect.poll(async () => page.evaluate(() => (window as unknown as { __accountBridge: { start: number } }).__accountBridge.start)).toBe(1);
    expect(goConnectCalls).toBe(0);
    await expect(page.getByRole("button", { name: "Conectando…" })).toBeDisabled();

    connected = true;
    await page.reload();
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.evaluate(() => {
      const calls = { start: 0, clear: 0 };
      (window as unknown as { __accountBridge: typeof calls }).__accountBridge = calls;
      const wails = ((window as unknown as { wails?: Record<string, unknown> }).wails ?? {}) as Record<string, unknown>;
      wails.stefaniStartGoogleLogin = () => { calls.start += 1; };
      wails.stefaniClearGoogleSession = () => { calls.clear += 1; };
      (window as unknown as { wails: Record<string, unknown> }).wails = wails;
    });
    await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: /^Cuenta/ }).click();
    await page.getByRole("button", { name: "Cerrar sesión" }).click();
    await expect.poll(async () => page.evaluate(() => (window as unknown as { __accountBridge: { clear: number } }).__accountBridge.clear)).toBe(1);
    expect(goSignOutCalls).toBe(1);
    await expect(page.getByRole("button", { name: "Conectar" })).toBeVisible();
  });

  test("imports an account playlist and reaches playback and download actions", async ({ page }) => {
    let importCalls = 0;
    let downloadArgs: unknown = null;
    await page.route("**/wails/runtime", (route) => {
      const req = route.request();
      const args = req.method() === "POST" ? req.postDataJSON()?.args : null;
      if (args?.methodID === 514642179) return route.fulfill({ json: connectedAccount });
      if (args?.methodID === 2835084772) return route.fulfill({ json: [accountPlaylist] });
      if (args?.methodID === 455781904) { importCalls += 1; return route.fulfill({ json: { imported: [importedTrack], skipped: [], notice: "Lista importada", playlist: importedPlaylist } }); }
      if (args?.methodID === 1080995441) return route.fulfill({ json: [importedPlaylist] });
      if (args?.methodID === 3375718916) return route.fulfill({ json: [importedTrack] });
      if (args?.methodID === 1980213554) { downloadArgs = args.args; return route.fulfill({ json: { batchId: "batch-1", title: "Lista importada", queued: 1, skipped: 0, failed: 0 } }); }
      if (args?.methodID === 2431089711) return route.fulfill({ json: { items: [], totalBytes: 0, freeBytes: 0, activeCount: 1, completedCount: 0, failedCount: 0, lowSpace: false, folder: "" } });
      if (args?.methodID === 3113468028) return route.fulfill({ json: "/media/ytmusic:import1" });
      return route.continue();
    });
    await page.route("**/media/ytmusic:import1", (route) => route.fulfill({ contentType: "audio/wav", body: Buffer.alloc(44) }));
    await page.goto("/?mobile=1");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await page.getByRole("navigation", { name: "Navegación principal" }).getByRole("button", { name: "Ajustes" }).click();
    await page.getByRole("button", { name: /^Cuenta/ }).click();
    await page.getByRole("button", { name: "Importar" }).click();
    await expect.poll(() => importCalls).toBe(1);
    await expect(page.getByRole("heading", { name: "Lista importada", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Reproducir Importada" }).click();
    await expect(page.getByRole("button", { name: /Abrir reproductor: Importada/ })).toBeVisible();
    await page.getByRole("button", { name: "Descargar" }).click();
    await expect.poll(() => downloadArgs).not.toBeNull();
    expect(downloadArgs).toEqual([["ytmusic:import1"], "Lista importada"]);
  });
});
