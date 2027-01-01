import { expect, test, type Page } from "@playwright/test";

/**
 * End-to-end coverage of the MVP's core flows against the real Go backend.
 * Audio decoding is not asserted: headless Chromium has no audio device, so the
 * tests assert the states the app derives from the catalog and the database.
 */

async function waitForApp(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Inicio" })).toBeVisible();
  await expect(page.getByText("Accesos rápidos")).toBeVisible();
}

test.describe("STEFANI desktop shell", () => {
  test("loads the library from the Go service", async ({ page }) => {
    const consoleErrors: string[] = [];
    const failed = new Map<string, string>();
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });
    // A console error about a resource does not name it, and a runtime CallError
    // only says 422. The body carries the message, so it is kept with the URL.
    page.on("response", (response) => {
      if (response.status() < 400) return;
      if (!response.url().startsWith("http://127.0.0.1:8080")) return;
      const key = `${response.status()} ${response.url()}`;
      failed.set(key, "");
      const call = response.request().postData()?.replace(/\s+/g, " ").slice(0, 160) ?? "";
      response
        .text()
        .then((body) => failed.set(key, `${call} -> ${body.replace(/\s+/g, " ").slice(0, 240)}`))
        .catch(() => {});
    });

    await waitForApp(page);

    // The sidebar dropped its counters: the active section is what it shows now.
    await expect(page.getByRole("button", { name: "Inicio", exact: true })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(page.getByRole("button", { name: /Reproducir Midnight Signals/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Reproducir Paper Boats/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /Reproducir Slow Morning/ })).toBeVisible();

    // The bodies resolve asynchronously; give them a beat before asserting.
    await page.waitForTimeout(300);
    const failures = [...failed.entries()].map(([key, body]) => (body ? `${key}: ${body}` : key));
    expect(failures).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("shows the startup credit while the library loads", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    let allowBootstrap!: () => void;
    const pending = new Promise<void>((resolve) => { allowBootstrap = resolve; });
    await page.route("**/wails/runtime", async (route) => {
      const req = route.request();
      if (req.method() === "POST" && req.postDataJSON()?.args?.methodID === 3259567964) await pending;
      await route.continue();
    });
    await page.goto("/");
    const intro = page.getByRole("region", { name: "Iniciando Stefani" });
    try {
      await expect(intro.getByRole("status")).toHaveText("Cargando tu biblioteca…");
      await expect(intro.getByText("@LuiisDev21")).toBeVisible();
      await expect(intro.locator("i").first()).toHaveCSS("animation-name", "none");
      await expect(page.getByRole("heading", { name: "Inicio" })).toHaveCount(0);
    } finally {
      allowBootstrap();
    }
    await expect(page.getByRole("heading", { name: "Inicio" })).toBeVisible();
    await expect(intro).toHaveCount(0);
  });

  test("keeps the playback output controls without a speed button", async ({ page }) => {
    await waitForApp(page);
    await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
    const transport = page.locator("footer.app-playerbar");
    await expect(transport.getByRole("button", { name: /^Velocidad de reproducci.n:/i })).toHaveCount(0);
    await expect(transport.getByRole("button", { name: "Abrir modo inmersivo" })).toBeEnabled();
    await expect(transport.getByRole("slider", { name: "Volumen" })).toBeVisible();
    const mute = transport.getByRole("button", { name: "Silenciar" });
    if (!(await mute.isVisible())) await transport.getByRole("button", { name: "Activar sonido" }).click();
    await mute.click();
    await expect(transport.getByRole("button", { name: "Activar sonido" })).toBeVisible();
    await transport.getByRole("button", { name: "Activar sonido" }).click();
  });

  test("navigates every section and keeps aria-current on the active one", async ({ page }) => {
    await waitForApp(page);

    for (const [label, heading] of [
      ["Biblioteca", "Biblioteca"],
      ["Listas", "Listas"],
      ["Favoritos", "Favoritos"],
      ["Ajustes", "Ajustes"],
      ["Inicio", "Inicio"],
    ] as const) {
      await page.getByRole("button", { name: label, exact: true }).click();
      await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
      await expect(page.getByRole("button", { name: label, exact: true })).toHaveAttribute(
        "aria-current",
        "page",
      );
    }
  });

  test("shows word-synced lyrics with the Spanish reading for a demo track", async ({ page }) => {
    await waitForApp(page);
    await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();

    const panel = page.locator("aside[data-lyrics-state]");
    // Sync information remains accessible without a visible panel heading.
    await expect(panel).toHaveAttribute("aria-description", "palabra por palabra");
    // The IPA transcription was removed; only the reading in Spanish remains.
    await expect(panel.getByText("/wiː ˈfoʊldɪd wɜːrdz ˈɪntuː ə boʊt/")).toHaveCount(0);
    await expect(panel.getByText("uii fóuldid uérds íntu a bóut")).toBeVisible();
    await expect(panel.getByText("Doblamos palabras en un barco")).toBeVisible();
  });

  test("keeps the equaliser on after a reload", async ({ page }) => {
    await waitForApp(page);
    await page.getByRole("button", { name: "Ajustes" }).click();

    const settingsNav = page.getByRole("navigation", { name: "Secciones de ajustes" });
    await settingsNav.getByRole("button", { name: "Audio", exact: true }).click();

    const eq = page.getByRole("switch", { name: "Ecualizador" });
    // The suite shares one profile, so the starting state is whatever the last
    // run left behind: turn it on only if it is off.
    if ((await eq.getAttribute("aria-checked")) !== "true") await eq.click();
    await expect(eq).toHaveAttribute("aria-checked", "true");

    await page.getByRole("combobox", { name: "Preset del ecualizador" }).click();
    await page.getByRole("option", { name: "Graves", exact: true }).click();
    await expect(page.getByRole("slider", { name: "Banda 62 hercios" })).toHaveValue("5");

    // The store writes behind a debounce; the page must not reload first.
    await page.waitForTimeout(700);
    await page.reload();
    await page.getByRole("button", { name: "Ajustes" }).click();
    await page
      .getByRole("navigation", { name: "Secciones de ajustes" })
      .getByRole("button", { name: "Audio", exact: true })
      .click();
    await expect(page.getByRole("switch", { name: "Ecualizador" })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("combobox", { name: "Preset del ecualizador" })).toHaveText("Graves");
  });

  test("creates a playlist that survives a reload", async ({ page }) => {
    const name = `Rutina ${Date.now()}`;
    await waitForApp(page);
    await page.getByRole("button", { name: "Listas", exact: true }).click();
    await page.getByRole("button", { name: "Nueva lista" }).click();
    await page.getByLabel("Nombre de la lista").fill(name);
    await page.getByRole("button", { name: "Crear", exact: true }).click();

    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();

    await page.reload();
    await page.getByRole("button", { name: "Listas", exact: true }).click();
    await expect(page.getByText(name).first()).toBeVisible();
  });

  test("keeps study controls out of the lyric panel and offers About in the player bar", async ({ page }) => {
    await waitForApp(page);
    await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
    const panel = page.locator("aside[data-lyrics-state]");
    await expect(panel).toHaveAttribute("aria-description", "palabra por palabra");

    await expect(page.getByRole("button", { name: "Generar traducción" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Importar archivo .lrc" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Pronunciación", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Traducción", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Acerca de esta canción" })).toBeVisible();
  });

  test("rejects an insecure AI endpoint before saving", async ({ page }) => {
    await waitForApp(page);
    await page.getByRole("button", { name: "Ajustes", exact: true }).click();
    await page
      .getByRole("navigation", { name: "Secciones de ajustes" })
      .getByRole("button", { name: "Proveedor de IA", exact: true })
      .click();

    await page.locator('input[placeholder="https://api.openai.com/v1"]').fill("http://example.com/v1");
    await page.getByRole("button", { name: "Guardar cambios" }).click();

    await expect(page.getByRole("alert")).toContainText("https");
  });

  test("searches from the bar and opens the results under it", async ({ page }) => {
    await waitForApp(page);
    await page.getByLabel("Buscar canciones").fill("paper boats");

    const results = page.getByRole("listbox", { name: "Resultados de búsqueda" });
    await expect(results).toBeVisible();
    await expect(results.getByRole("option", { name: /Paper Boats/ }).first()).toBeVisible();
    await expect(results.getByRole("option", { name: /Slow Morning/ })).toHaveCount(0);

    // Picking one plays it and folds the list away.
    await results.getByRole("option", { name: /Paper Boats/ }).first().click();
    await expect(results).toBeHidden();
    await expect(page.getByLabel("Buscar canciones")).toHaveValue("");
  });
});

test("restores the local queue and position without autoplay after reload", async ({ page }) => {
  await waitForApp(page);
  await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
  const audio = page.locator("audio[data-stefani-player]");
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.readyState)).toBeGreaterThanOrEqual(1);
  await audio.evaluate(async (el: HTMLAudioElement) => {
    el.pause();
    await new Promise<void>(resolve => {
      el.addEventListener("seeked", () => resolve(), { once: true });
      el.currentTime = 1.5;
    });
  });
  await page.reload();

  const resume = page.getByRole("button", { name: "Continuar escuchando" });
  await expect(resume).toBeVisible();
  await expect(page.getByRole("heading", { name: "Paper Boats" })).toBeVisible();
  expect(await audio.evaluateAll(elements => elements.every(node => {
    const el = node as HTMLAudioElement;
    return el.paused && !el.getAttribute("src");
  }))).toBe(true);
  await page.evaluate(() => {
    document.addEventListener("playing", event => {
      if (event.target instanceof HTMLAudioElement && event.target.dataset.stefaniPlayer) {
        document.body.dataset.resumedAt = String(event.target.currentTime);
      }
    }, { capture: true, once: true });
  });
  await resume.click();
  await expect.poll(() => page.evaluate(() => Number(document.body.dataset.resumedAt))).toBeGreaterThanOrEqual(1.45);
});

// Only the signed-in Home feed is simulated. The rest of the app runs on Go.
test("gives songs a responsive grid and keeps collections in an artwork rail", async ({ page }, testInfo) => {
  const song = (index: number) => ({
    title: "Selection " + index, subtitle: "Music for tonight", artist: "Stefani",
    cover: "", videoId: "fixture-" + index, listId: "", artistId: "",
  });
  const collection = (title: string, index: number, dark: string, bright: string) => ({
    title, subtitle: "Playlist", artist: "",
    cover: "data:image/svg+xml," + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 152 152"><path fill="' + dark +
      '" d="M0 0h152v152H0z"/><circle cx="80" cy="70" r="47" fill="' + bright +
      '"/><path d="M-15 122L152 57v95H0z" fill="#101115" fill-opacity=".66"/></svg>',
    ),
    videoId: "", listId: "collection-" + index, artistId: "",
  });
  await page.route("**/wails/runtime", (route) => {
    const req = route.request();
    if (req.method() !== "POST" || req.postDataJSON()?.args?.methodID !== 2874917745) return route.continue();
    return route.fulfill({ json: [
      { title: "Para escuchar ahora", items: Array.from({ length: 10 }, (_, index) => song(index + 1)) },
      { title: "Colecciones", items: [
        collection("Noches tranquilas", 1, "#24313a", "#aab8b6"),
        collection("En movimiento", 2, "#3d2540", "#d38e93"),
        collection("Cerca del mar", 3, "#102d38", "#6ca598"),
      ] },
    ] });
  });
  await waitForApp(page);
  const songs = page.locator('[data-shelf-layout="songs"]');
  const collections = page.locator('[data-shelf-layout="collections"]');
  await expect(songs.getByRole("listitem")).toHaveCount(8);
  await expect(collections.getByRole("listitem")).toHaveCount(3);
  await expect(page.locator(".app-side-panel")).toHaveCount(0);
  const columns = () => songs.evaluate((node) => getComputedStyle(node).gridTemplateColumns.trim().split(/ +/).length);
  await expect.poll(columns).toBeGreaterThan(1);
  await page.screenshot({ path: testInfo.outputPath("inicio-musical.png") });

  await page.setViewportSize({ width: 420, height: 800 });
  await expect.poll(columns).toBe(1);
  await expect.poll(() => page.locator("main").evaluate((main) => main.scrollWidth - main.clientWidth)).toBeLessThanOrEqual(1);
  await page.getByRole("button", { name: "Ver todas" }).click();
  await expect(songs.getByRole("listitem")).toHaveCount(10);
  await page.getByRole("button", { name: "Ver menos" }).click();
  await expect(songs.getByRole("listitem")).toHaveCount(8);

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
  await expect(page.locator("aside[data-lyrics-state]")).toBeVisible();
});

test("switches the immersive visual scene without resetting local audio", async ({ page }) => {
  await waitForApp(page);
  await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
  const open = page.getByRole("button", { name: "Abrir modo inmersivo" });
  await open.hover();
  await expect(page.getByRole("tooltip")).toHaveText("Abrir modo inmersivo");
  await open.click();
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  const scene = page.getByRole("dialog", { name: "Modo inmersivo" });
  const audio = page.locator("audio[data-stefani-player]");
  await expect(scene).toHaveAttribute("data-immersive-scene", "cover");
  await expect(scene.locator("canvas")).toHaveCount(0);
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0);
  const before = await audio.evaluate((el: HTMLAudioElement) => ({ time: el.currentTime, src: el.currentSrc }));
  const thumb = scene.locator(".immersive-style-thumb");
  await expect(thumb).toHaveCSS("background-color", "rgba(255, 255, 255, 0.14)");
  await expect(scene.locator(".immersive-style-switch")).toHaveCSS("background-color", "rgba(12, 12, 15, 0.4)");
  const start = (await thumb.boundingBox())!.x;
  await scene.getByRole("button", { name: "Cl\u00e1sico" }).click();
  await expect(scene).toHaveAttribute("data-immersive-scene", "classic");
  await expect.poll(async () => (await thumb.boundingBox())!.x).toBeGreaterThan(start + 50);
  await scene.getByRole("button", { name: "Portada" }).click();
  await expect(scene.locator("canvas")).toHaveCount(0);
  const after = await audio.evaluate((el: HTMLAudioElement) => ({ time: el.currentTime, src: el.currentSrc, paused: el.paused }));
  expect(after.src).toBe(before.src);
  expect(after.time).toBeGreaterThanOrEqual(before.time);
  expect(after.paused).toBe(false);
  await expect(scene.getByRole("region", { name: "Letra" })).toBeVisible();
});

test("pulses the immersive artwork with real bass hits and respects the setting", async ({ page }) => {
  const cover = "data:image/svg+xml," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect width="128" height="128" fill="#537678"/></svg>',
  );
  await page.route("**/wails/runtime", async (route) => {
    const req = route.request();
    if (req.method() !== "POST" || req.postDataJSON()?.args?.methodID !== 3259567964) return route.continue();
    const response = await route.fetch();
    const data = await response.json();
    for (const track of data.library ?? []) track.artworkUrl = cover;
    return route.fulfill({ response, json: data });
  });
  const sampleRate = 24000;
  const frames = sampleRate * 14;
  const wav = Buffer.alloc(44 + 2 * frames);
  wav.write("RIFF", 0); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24); wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write("data", 36); wav.writeUInt32LE(frames * 2, 40);
  for (let i = 0; i < frames; i++) {
    const t = i / sampleRate;
    const hit = (t + .12) % .72;
    const amplitude = hit < .15 ? Math.min(1, hit / .008) * Math.exp(-hit * 18) : 0;
    wav.writeInt16LE(Math.round(17000 * amplitude * Math.sin(2 * Math.PI * 70 * t)), 44 + i * 2);
  }
  await page.route("**/media/**", (route) => route.fulfill({ contentType: "audio/wav", body: wav }));
  await waitForApp(page);
  await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
  await page.getByRole("button", { name: "Abrir modo inmersivo" }).click();
  const immersive = page.getByRole("dialog", { name: "Modo inmersivo" });
  const pulsing = () => immersive.locator("[data-cover-pulse]").evaluate((node) =>
    node.getAnimations().some((animation) => animation.playState === "running" &&
      (animation.effect as KeyframeEffect | null)?.getKeyframes().some((frame) => Number(frame.scale) > 1.04)),
  );
  await expect.poll(pulsing, { intervals: [45], timeout: 6000 }).toBe(true);
  await immersive.getByRole("button", { name: "Clásico" }).click();
  await expect.poll(pulsing, { intervals: [45], timeout: 6000 }).toBe(true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(pulsing).toBe(false);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(pulsing, { intervals: [45], timeout: 6000 }).toBe(true);
  await immersive.getByRole("button", { name: "Pausar" }).click();
  await expect.poll(pulsing).toBe(false);

  await immersive.getByRole("button", { name: "Salir del modo inmersivo" }).click();
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  const setting = page.getByRole("switch", { name: "Latido de la portada" });
  await expect(setting).toHaveAttribute("aria-checked", "true");
  await setting.click();
  await page.reload();
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  await expect(setting).toHaveAttribute("aria-checked", "false");
});

test("uses the cover accent on both playback waves and restores the neutral theme stroke", async ({ page }) => {
  const cover = "data:image/svg+xml," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect width="128" height="128" fill="#19a998"/></svg>',
  );
  await page.addInitScript(() => localStorage.setItem("stefani.accent", "cover"));
  await page.route("**/wails/runtime", async (route) => {
    const request = route.request();
    if (request.method() !== "POST" || request.postDataJSON()?.args?.methodID !== 3259567964) return route.continue();
    const response = await route.fetch();
    const data = await response.json();
    for (const track of data.library ?? []) track.artworkUrl = cover;
    return route.fulfill({ response, json: data });
  });
  await waitForApp(page);
  await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
  const wave = page.locator(".app-playerbar svg[role=slider] path");
  await expect(wave).toHaveAttribute("stroke", /^#[\da-f]{6}$/i);
  const tint = await wave.getAttribute("stroke");
  expect(tint).not.toBe("#ffffff");

  await page.getByRole("button", { name: "Abrir modo inmersivo" }).click();
  const immersive = page.getByRole("dialog", { name: "Modo inmersivo" });
  await expect(immersive.locator("svg[role=slider] path")).toHaveAttribute("stroke", tint!);
  await immersive.getByRole("button", { name: "Salir del modo inmersivo" }).click();
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  await page.getByRole("button", { name: "Apariencia", exact: true }).click();
  await page.getByRole("button", { name: "Del tema", exact: true }).click();
  await expect(wave).toHaveAttribute("stroke", "var(--color-ink)");
});

test("opens a colored record sleeve and keeps its play action reachable after scrolling", async ({ page }, testInfo) => {
  const cover = "data:image/svg+xml," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192"><rect width="192" height="192" fill="#1c5778"/><circle cx="96" cy="96" r="64" fill="#f3965a"/></svg>',
  );
  let tracks: Record<string, unknown>[] = [];
  await page.route("**/wails/runtime", async (route) => {
    const req = route.request();
    const method = req.method() === "POST" ? req.postDataJSON()?.args?.methodID : 0;
    if (method === 3259567964) {
      const response = await route.fetch();
      const data = await response.json();
      tracks = data.library ?? [];
      return route.fulfill({ response, json: data });
    }
    if (method === 2874917745) return route.fulfill({ json: [
      { title: "Discos", items: [{ title: "Noches de puerto", cover, listId: "album-fixture", videoId: "", artistId: "", subtitle: "Álbum" }] },
    ] });
    if (method === 3916917430) return route.fulfill({ json: {
      id: "album-fixture", title: "Noches de puerto", kind: "album", cover, artist: "Paper Band", artistId: "", subtitle: "Álbum • 2026", meta: "",
      tracks: Array.from({ length: 36 }, (_, index) => index === 0 ? tracks[0] : { ...tracks[0], id: "fixture-" + index, title: "Demo " + index }),
      shelves: [],
    } });
    return route.continue();
  });
  await waitForApp(page);
  await page.getByRole("button", { name: "Abrir Noches de puerto" }).click();
  await expect(page.getByRole("heading", { name: "Noches de puerto", level: 1 })).toBeVisible();
  await expect.poll(() => page.locator(".collection-header").evaluate((el) =>
    (el as HTMLElement).style.getPropertyValue("--sleeve-pigment"))).toMatch(/^#[0-9a-f]{6}$/i);
  await page.screenshot({ path: testInfo.outputPath("stefani-coleccion.png") });
  const stage = page.locator("#main-content");
  await stage.evaluate((el) => { el.scrollTop = 660; });
  const pin = stage.locator(".collection-pin");
  await expect(pin).toHaveAttribute("data-pinned", "true");
  await pin.getByRole("button", { name: "Reproducir", exact: true }).click();
  await expect.poll(() => page.locator("audio[data-stefani-player]").evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0);
  await stage.evaluate((el) => { el.scrollTop = 0; });
  await expect(pin).toHaveAttribute("data-pinned", "false");
});

test("adds and moves queue entries without interrupting playback; opens the queue at narrow width", async ({ page }) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  const library = page.locator("#main-content").getByRole("list", { name: "Canciones" });
  await library.getByRole("button", { name: /^Reproducir / }).first().click();
  const audio = page.locator("audio[data-stefani-player]");
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0);
  const before = await audio.evaluate((el: HTMLAudioElement) => el.currentSrc);
  const add = library.getByRole("button", { name: /^Añadir .* a la cola$/ }).first();
  const name = (await add.getAttribute("aria-label"))!.slice(7, -10);
  await add.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Añadida a la cola", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Cola de reproducción" }).click();
  const queue = page.getByRole("complementary", { name: "Cola", exact: true });
  const rows = queue.locator("[data-queue-key]");
  await expect(rows).toHaveCount(3);
  await expect(rows.last()).toContainText(name);
  await rows.last().getByRole("button", { name: /^Subir / }).focus();
  await page.keyboard.press("Enter");
  await expect(rows.nth(1)).toContainText(name);
  expect(await audio.evaluate((el: HTMLAudioElement) => ({ src: el.currentSrc, paused: el.paused }))).toEqual({ src: before, paused: false });

  await page.setViewportSize({ width: 520, height: 800 });
  await expect(queue).toBeVisible();
  await expect(queue.getByRole("separator")).not.toBeVisible();
  await queue.getByRole("button", { name: "Volver a la letra" }).click();
  await expect(queue).toHaveCount(0);
});

test("paints the first lyric halo beyond the text without clipping its sweep", async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    localStorage.setItem("stefani.lyrics", JSON.stringify({ glow: true, animate: true }));
    localStorage.setItem("stefani:immersive-scene:v1", "classic");
  });
  await waitForApp(page);
  await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
  await page.getByRole("button", { name: "Abrir modo inmersivo" }).click();
  const scene = page.getByRole("dialog", { name: "Modo inmersivo" });
  await expect(scene).toHaveAttribute("data-immersive-scene", "classic");
  await scene.getByRole("button", { name: "Pausar", exact: true }).click();
  const line = scene.getByRole("button", { name: "Ir a: We folded words into a boat" });
  await line.click();
  const word = line.locator('[data-word="We"]');
  await expect(word).toHaveAttribute("data-halo", "");
  const paint = await word.evaluate((el) => {
    const scroll = el.closest(".lyric-scroll")!;
    return {
      bleed: el.getBoundingClientRect().left - scroll.getBoundingClientRect().left,
      shadow: getComputedStyle(el, "::before").textShadow,
      sweepShadow: getComputedStyle(el, "::after").textShadow,
    };
  });
  expect(paint.bleed).toBeGreaterThan(20);
  expect(paint.shadow).not.toBe("none");
  expect(paint.sweepShadow).toBe("none");
  await page.screenshot({ path: testInfo.outputPath("halo-clasico.png"), animations: "disabled" });
});

test("updates the same favorite in the player, library and on reload", async ({ page }) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  const row = page.locator("#main-content .record-tracks > li").filter({ has: page.getByText("Paper Boats", { exact: true }) });
  await row.getByRole("button", { name: "Reproducir Paper Boats", exact: true }).click();
  const bar = page.locator(".app-playerbar").locator(".favorite-button");
  const heart = row.locator(".favorite-button");
  const initial = await bar.getAttribute("aria-pressed");
  const next = initial === "true" ? "false" : "true";
  await bar.click();
  await expect(bar).toHaveAttribute("aria-pressed", next);
  await expect(heart).toHaveAttribute("aria-pressed", next);
  await expect(bar).not.toHaveAttribute("aria-disabled", "true");
  await page.reload();
  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  await expect(heart).toHaveAttribute("aria-pressed", next);
  await expect(bar).toHaveAttribute("aria-pressed", next);
  await heart.click();
  await expect(bar).toHaveAttribute("aria-pressed", initial!);
  await expect(heart).not.toHaveAttribute("aria-disabled", "true");
});

test("shuffles the upcoming queue and restores its order without restarting the song", async ({ page }) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  const library = page.locator("#main-content").getByRole("list", { name: "Canciones" });
  await library.getByRole("button", { name: /^Reproducir / }).first().click();
  const audio = page.locator("audio[data-stefani-player]");
  await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0);
  const before = await audio.evaluate((el: HTMLAudioElement) => ({ src: el.currentSrc, time: el.currentTime }));
  await page.getByRole("button", { name: "Cola de reproducción" }).click();
  const queue = page.getByRole("complementary", { name: "Cola", exact: true });
  const rows = queue.locator("[data-queue-key]");
  await expect(rows).toHaveCount(2);
  const first = await rows.first().getAttribute("data-queue-key");
  const second = await rows.last().getAttribute("data-queue-key");
  await page.getByRole("button", { name: "Activar reproducción aleatoria" }).click();
  await expect(page.getByRole("button", { name: "Desactivar reproducción aleatoria" })).toHaveAttribute("aria-pressed", "true");
  await expect(rows.first()).toHaveAttribute("data-queue-key", second!);
  await page.getByRole("button", { name: "Desactivar reproducción aleatoria" }).click();
  await expect(rows.first()).toHaveAttribute("data-queue-key", first!);
  const after = await audio.evaluate((el: HTMLAudioElement) => ({ src: el.currentSrc, time: el.currentTime, paused: el.paused }));
  expect(after.src).toBe(before.src);
  expect(after.time).toBeGreaterThanOrEqual(before.time);
  expect(after.paused).toBe(false);
});

test("shows just the current title and artist after repeated song changes", async ({ page }) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  const songs = page.locator("#main-content .record-tracks > li");
  await expect(songs).toHaveCount(3);
  const bar = page.locator(".app-playerbar");
  const credits = bar.locator(".transport-credits");
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /same key|unique key/i.test(message.text())) consoleErrors.push(message.text());
  });

  for (const name of ["Slow Morning", "Paper Boats", "Midnight Signals", "Paper Boats", "Slow Morning", "Midnight Signals"]) {
    await songs.getByRole("button", { name: "Reproducir " + name, exact: true }).click();
    await expect(credits).toHaveCount(1);
    await expect(credits.locator("p").first()).toHaveText(name);
    await expect(credits.getByRole("button", { name: "Stefani Studio", exact: true })).toHaveCount(1);
    await expect(bar.locator(".favorite-button")).toHaveCount(1);
  }
  expect(consoleErrors).toEqual([]);
});

test("anchors the wave to the first pin while the body animates", async ({ page }) => {
  await waitForApp(page);
  await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
  await page.locator(".app-playerbar").getByRole("button", { name: "Pausar", exact: true }).waitFor();
  const slider = page.locator(".app-playerbar svg[role=slider]");
  for (let i = 0; i < 3; i++) await slider.press("ArrowRight");
  await expect.poll(() => slider.locator("path").getAttribute("d")).toContain("C");
  const measured = await slider.evaluate((root) => new Promise<{
    motion: boolean; tailError: number; headError: number; fixedPins: boolean;
  }>((done) => {
    const path = root.querySelector("path")!;
    const pin = (kind: string) => Number(root.querySelector("[data-wave-" + kind + "]")?.getAttribute("cx"));
    const start = pin("start"), end = pin("end");
    const paths = new Set<string>();
    let tailError = 0, headError = 0, fixedPins = true;
    let n = 0;
    function frame() {
      paths.add(path.getAttribute("d") ?? "");
      const length = path.getTotalLength();
      const first = path.getPointAtLength(0);
      const last = path.getPointAtLength(length);
      tailError = Math.max(tailError, Math.abs(first.x - start), Math.abs(first.y - 14));
      headError = Math.max(headError, Math.abs(last.x - pin("head")), Math.abs(last.y - 14));
      fixedPins &&= pin("start") === start && pin("end") === end;
      if (++n < 18) requestAnimationFrame(frame);
      else done({ motion: paths.size > 4, tailError, headError, fixedPins });
    }
    requestAnimationFrame(frame);
  }));
  expect(measured.fixedPins).toBe(true);
  expect(measured.motion).toBe(true);
  expect(measured.tailError).toBeLessThan(.02);
  // The visual path may be one render frame behind the moving playhead.
  expect(measured.headError).toBeLessThan(1);
  await page.locator(".app-playerbar").getByRole("button", { name: "Pausar", exact: true }).click();
  await expect(slider.locator("path")).toHaveAttribute("d", /^M3\.4 14 H/);
  await slider.press("Home");
  await expect(slider.locator("[data-wave-head]")).toHaveCount(0);
  await expect(slider.locator("[data-wave-start]")).toHaveAttribute("cx", "3.4");
  await slider.press("End");
  await expect.poll(async () => Math.abs(Number(await slider.locator("[data-wave-end]").getAttribute("cx"))
    - Number(await slider.locator("[data-wave-head]").getAttribute("cx")))).toBeLessThan(.02);
});

test("shows the song sleeve and primary source before secondary details arrive", async ({ page }, testInfo) => {
  let releaseLead!: () => void;
  let releaseDetails!: () => void;
  const lead = new Promise<void>((resolve) => { releaseLead = resolve; });
  const details = new Promise<void>((resolve) => { releaseDetails = resolve; });
  const base = {
    trackId: "demo:paper-boats", subject: "album", available: true, excerpt: "Texto verificado del álbum de prueba.",
    generated: false, needsSetup: false, summary: "", notice: "", stale: false, updatedAt: 1,
    excerptUrl: "https://example.test/album", searchUrl: "", sections: [], facts: [], photos: [],
    sources: [{ id: "test", title: "Fuente de prueba", url: "https://example.test/album", license: "CC BY-SA" }],
  };
  await page.route("**/wails/runtime", async (route) => {
    const req = route.request();
    const id = req.method() === "POST" ? req.postDataJSON()?.args?.methodID : 0;
    if (id === 3890945442) {
      await lead;
      return route.fulfill({ json: { ...base, detailsPending: true } });
    }
    if (id === 1558919174) {
      await details;
      return route.fulfill({ json: { ...base, facts: [{ label: "Año", value: "2026" }], detailsPending: false } });
    }
    return route.continue();
  });
  try {
    await waitForApp(page);
    await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
    await page.getByRole("button", { name: "Acerca de esta canción" }).click();
    const panel = page.getByRole("complementary", { name: "Acerca de esta canción" });
    await expect(panel.getByRole("heading", { name: "Paper Boats" })).toBeVisible();
    await expect(panel.getByRole("status", { name: "Buscando fuentes" })).toBeVisible();
    releaseLead();
    await expect(panel.getByRole("heading", { name: "Sobre el álbum" })).toBeVisible();
    await expect(panel.getByText(base.excerpt)).toBeVisible();
    await expect(panel.getByText(/Año: 2026/)).toHaveCount(0);
    releaseDetails();
    await expect(panel.getByText(/Año: 2026/)).toBeVisible();

    await panel.getByRole("button", { name: "Volver a la letra" }).click();
    await page.getByRole("button", { name: "Acerca de esta canción" }).click();
    await expect(panel.getByText(base.excerpt)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("ficha-de-cancion.png") });
  } finally {
    releaseLead();
    releaseDetails();
  }
});

test("finds playback settings without accents and keeps advanced fields out of the way", async ({ page }, testInfo) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  const input = page.getByRole("searchbox", { name: "Buscar ajustes" });
  const nav = page.getByRole("navigation", { name: "Secciones de ajustes" });
  await expect(nav.getByRole("button", { name: "Apariencia" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: "Guardar cambios" })).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath("ajustes.png") });
  await input.fill("ingles pronunciacion");
  await expect(nav.getByRole("button", { name: "Letras", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("combobox", { name: "Inglés para la pronunciación generada" })).toBeVisible();
  await input.fill("reintentos");
  await expect(nav.getByRole("button", { name: "Proveedor de IA" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByLabel("Reintentos")).toBeHidden();
  await page.getByText("Opciones avanzadas", { exact: true }).click();
  await expect(page.getByLabel("Reintentos")).toBeVisible();
  await input.fill("nada existe");
  await page.getByRole("button", { name: "Limpiar búsqueda" }).click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("");
});

test("selects Cerebras and serves every provider logo locally", async ({ page }) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  await page.getByRole("searchbox", { name: "Buscar ajustes" }).fill("cerebras");
  await expect(page.getByRole("heading", { name: "Proveedor de IA" })).toBeVisible();
  await page.getByRole("button", { name: "Cerebras", exact: true }).click();
  await expect(page.getByRole("button", { name: "Cerebras", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("URL base")).toHaveValue("https://api.cerebras.ai/v1");
  const model = page.getByRole("textbox", { name: "Modelo", exact: true });
  await expect(model).toHaveValue("gpt-oss-120b");
  await page.getByRole("combobox", { name: "Modelos sugeridos" }).click();
  await expect(page.getByRole("option", { name: "gpt-oss-120b" })).toBeVisible();
  await page.getByRole("option", { name: "qwen-3.8-27b" }).click();
  await expect(model).toHaveValue("qwen-3.8-27b");
  const assets = await page.locator(".provider-mark").evaluateAll(async (marks) => {
    return Promise.all(marks.map(async (mark) => {
      const value = getComputedStyle(mark).maskImage;
      const url = value.match(/\/provider-icons\/[a-z-]+\.svg/)?.[0];
      if (!url) return null;
      const res = await fetch(url);
      return { url, exists: res.ok && (await res.text()).startsWith("<svg") };
    }));
  });
  expect(assets).toHaveLength(11);
  expect(assets.every((asset) => asset?.exists)).toBe(true);
  expect(assets.map((asset) => asset?.url)).toContain("/provider-icons/cerebras.svg");
});

test("offers seven desktop themes, preserves the original names on disk and restores Bosque", async ({ page }, testInfo) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  const choices = page.getByRole("group", { name: "Tema", exact: true });
  await expect(choices.getByRole("button")).toHaveCount(7);
  const html = page.locator("html");
  await expect(choices.locator("[data-theme-preview]")).toHaveCount(7);
  const initial = await html.getAttribute("data-stefani-theme");
  const forest = choices.getByRole("button", { name: "Bosque", exact: true });
  const light = choices.getByRole("button", { name: "Claro", exact: true });
  expect(await forest.locator("svg[data-theme-preview]").evaluate((node) =>
    getComputedStyle(node).getPropertyValue("--color-bg").trim())).toBe("#0d1813");
  expect(await light.locator("svg[data-theme-preview]").evaluate((node) =>
    getComputedStyle(node).getPropertyValue("--color-bg").trim())).toBe("#f5f1e8");
  await forest.hover();
  await expect(html).toHaveAttribute("data-stefani-theme", initial!);
  for (const [name, id, color] of [
    ["Oscuro", "stefani", "#07080a"],
    ["Claro", "papel", "#f5f1e8"],
    ["Medianoche", "medianoche", "#0b1424"],
    ["Vino", "vino", "#191117"],
    ["Niebla", "niebla", "#edf2f7"],
    ["Apple", "apple", "#0f0f10"],
    ["Bosque", "bosque", "#0d1813"],
  ]) {
    const option = choices.getByRole("button", { name, exact: true });
    await option.click();
    await expect(option).toHaveAttribute("aria-pressed", "true");
    await expect(html).toHaveAttribute("data-stefani-theme", id);
    expect(await html.evaluate((el) => getComputedStyle(el).getPropertyValue("--color-bg").trim())).toBe(color);
  }
  await page.screenshot({ path: testInfo.outputPath("temas-bosque.png") });
  await page.reload();
  await expect(html).toHaveAttribute("data-stefani-theme", "bosque");
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  await expect(choices.getByRole("button", { name: "Bosque", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("offers ARTPOP separately and loads its local typefaces in the immersive player", async ({ page }, testInfo) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  const section = page.getByRole("region", { name: /Selecci.n del desarrollador/ });
  const artpop = section.getByRole("button", { name: "ARTPOP", exact: true });
  await expect(artpop.locator("[data-theme-preview]")).toHaveAttribute("data-theme-preview", "artpop");
  await expect(page.getByRole("group", { name: "Tema", exact: true }).getByRole("button", { name: "ARTPOP" })).toHaveCount(0);
  await artpop.click();
  await expect(artpop).toHaveAttribute("aria-pressed", "true");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-stefani-theme", "artpop");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(13, 12, 19)");
  await expect(page.locator(".app-playerbar .transport-play")).toHaveCSS("background-color", "rgb(22, 75, 255)");
  await page.screenshot({ path: testInfo.outputPath("artpop-settings.png") });
  await waitForApp(page);
  await expect(html).toHaveAttribute("data-stefani-theme", "artpop");
  await expect(page.locator("body")).toHaveCSS("font-family", /Space Grotesk/);
  await expect(page.getByRole("heading", { name: "Inicio" })).toHaveCSS("font-family", /Syne/);
  await page.getByRole("button", { name: "Reproducir Paper Boats" }).click();
  await page.getByRole("button", { name: "Abrir modo inmersivo" }).click();
  const immersive = page.getByRole("dialog", { name: "Modo inmersivo" });
  await expect(immersive.locator("[data-line-scale]").first()).toHaveCSS("font-family", /Bodoni Moda/);
  const families = await page.evaluate(async () => Promise.all([
    ['500 18px "Space Grotesk"', "Porcelana"], ['800 28px "Syne"', "Inicio"], ['650 32px "Bodoni Moda"', "Música"],
  ].map(async ([font, sample]) => (await document.fonts.load(font, sample)).length)));
  expect(families).toEqual([1, 1, 1]);
  await page.screenshot({ path: testInfo.outputPath("artpop-immersive.png") });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  await page.getByRole("button", { name: "Bosque", exact: true }).click();
  await expect(html).toHaveAttribute("data-stefani-theme", "bosque");
  await expect(page.locator("body")).toHaveCSS("font-family", /^Inter/);
});

test("shows Joanne next to ARTPOP and preserves its distinct immersive styling", async ({ page }, testInfo) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  const dev = page.getByRole("region", { name: /Selecci.n del desarrollador/ });
  const joanne = dev.getByRole("button", { name: "Joanne", exact: true });
  await expect(dev.getByRole("button", { name: "ARTPOP", exact: true })).toBeVisible();
  await expect(joanne.locator("[data-theme-preview]")).toHaveAttribute("data-theme-preview", "joanne");
  await expect(page.getByRole("group", { name: "Tema", exact: true }).getByRole("button", { name: "Joanne", exact: true })).toHaveCount(0);
  await joanne.click();
  await expect(joanne).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(247, 241, 232)");
  await expect(page.locator(".app-playerbar .transport-play")).toHaveCSS("background-color", "rgb(212, 160, 173)");
  await page.screenshot({ path: testInfo.outputPath("joanne-settings.png"), animations: "disabled" });
  await waitForApp(page);
  await expect(page.locator("html")).toHaveAttribute("data-stefani-theme", "joanne");
  await expect(page.locator("body")).toHaveCSS("font-family", /Source Sans 3/);
  await expect(page.getByRole("heading", { name: "Inicio" })).toHaveCSS("font-family", /Source Serif 4/);
  await page.getByRole("button", { name: "Reproducir Paper Boats" }).click();
  await expect(page.locator(".app-playerbar svg .wave-pigment").first()).toHaveCSS("stroke", "rgb(139, 70, 93)");
  await page.getByRole("button", { name: "Abrir modo inmersivo" }).click();
  const immersive = page.getByRole("dialog", { name: "Modo inmersivo" });
  await expect(immersive).toHaveCSS("background-color", "rgb(32, 28, 33)");
  await expect(immersive.locator("[data-line-scale]").first()).toHaveCSS("font-family", /Source Serif 4/);
  await expect(immersive.locator("svg .wave-pigment").first()).toHaveCSS("stroke", "rgb(230, 181, 193)");
  const loaded = await page.evaluate(async () => Promise.all([
    ['500 16px "Source Sans 3"', "Opción"], ['600 34px "Source Serif 4"', "Canción"],
  ].map(async ([font, sample]) => (await document.fonts.load(font, sample)).length)));
  expect(loaded).toEqual([1, 1]);
  await page.screenshot({ path: testInfo.outputPath("joanne-immersive.png"), animations: "disabled" });
});

test("offers Paradise as a developer theme and keeps it through playback and reload", async ({ page }, testInfo) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  const dev = page.getByRole("region", { name: /Selecci.n del desarrollador/ });
  const paradise = dev.getByRole("button", { name: "Paradise", exact: true });
  await expect(paradise.locator("[data-theme-preview]")).toHaveAttribute("data-theme-preview", "paradise");
  await expect(page.getByRole("group", { name: "Tema", exact: true }).getByRole("button", { name: "Paradise" })).toHaveCount(0);
  await paradise.click();
  await expect(paradise).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(33, 26, 16)");
  await expect(page.locator(".app-playerbar .transport-play")).toHaveCSS("background-color", "rgb(231, 196, 126)");
  await page.screenshot({ path: testInfo.outputPath("paradise-settings.png"), animations: "disabled" });
  await waitForApp(page);
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-stefani-theme", "paradise");
  await expect(page.locator("body")).toHaveCSS("font-family", /Source Sans 3/);
  await expect(page.getByRole("heading", { name: "Inicio" })).toHaveCSS("font-family", /Oswald/);
  const loaded = await page.evaluate(async () => Promise.all([
    ['600 28px "Oswald"', "Música"], ['500 16px "Source Sans 3"', "Álbum"],
  ].map(async ([font, sample]) => (await document.fonts.load(font, sample)).length)));
  expect(loaded).toEqual([1, 1]);
  await page.screenshot({ path: testInfo.outputPath("paradise-home.png"), animations: "disabled" });
  await page.getByRole("button", { name: "Reproducir Paper Boats" }).click();
  await expect(page.locator(".app-playerbar svg .wave-pigment").first()).toHaveCSS("stroke", "rgb(231, 196, 126)");
  await page.getByRole("button", { name: "Abrir modo inmersivo" }).click();
  const immersive = page.getByRole("dialog", { name: "Modo inmersivo" });
  await expect(immersive).toHaveCSS("background-color", "rgb(33, 26, 16)");
  await immersive.getByRole("button", { name: "Portada" }).click();
  await expect(immersive.locator("[data-line-scale]").first()).toHaveCSS("font-family", /Source Sans 3/);
  await expect(immersive.locator("svg .wave-pigment").first()).toHaveCSS("stroke", "rgb(231, 196, 126)");
  await page.screenshot({ path: testInfo.outputPath("paradise-cover.png"), animations: "disabled" });
  await immersive.getByRole("button", { name: "Clásico" }).click();
  await expect(immersive).toHaveAttribute("data-immersive-scene", "classic");
  await page.screenshot({ path: testInfo.outputPath("paradise-classic.png"), animations: "disabled" });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  await page.getByRole("button", { name: "Bosque", exact: true }).click();
  await expect(html).toHaveAttribute("data-stefani-theme", "bosque");
  await expect(page.locator("body")).toHaveCSS("font-family", /^Inter/);
});

test("styles only Lady Gaga's artist profile and leaves its playback controls usable", async ({ page }, testInfo) => {
  const gagaId = "UCGKXb1syicud01CJOOFRykg";
  const cover = "data:image/svg+xml," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#bec0c8"/><path fill="#25232b" d="M17 256q7-70 74-90V83q0-64 41-62 62-2 66 67l-4 75q40 25 55 93z"/><ellipse cx="139" cy="114" rx="34" ry="53" fill="#e4d8da"/></svg>',
  );
  let tracks: Record<string, unknown>[] = [];
  await page.route("**/wails/runtime", async (route) => {
    const req = route.request();
    const args = req.method() === "POST" ? req.postDataJSON()?.args : null;
    if (args?.methodID === 3259567964) {
      const response = await route.fetch();
      const data = await response.json();
      tracks = data.library ?? [];
      return route.fulfill({ response, json: data });
    }
    if (args?.methodID === 2874917745) return route.fulfill({ json: [{
      title: "Para seguir escuchando",
      items: [
        { title: "Lady Gaga", artistId: gagaId, cover, videoId: "", listId: "", subtitle: "Artista" },
        { title: "Homenaje a Lady Gaga", artistId: "artist-tribute", cover, videoId: "", listId: "", subtitle: "Artista" },
        { title: "Álbum de Lady Gaga", artistId: "", cover, videoId: "", listId: "album-gaga", subtitle: "Álbum" },
      ],
    }] });
    if (args?.methodID === 3916917430) {
      const id = args.args[0];
      return route.fulfill({ json: {
        id, kind: id === "album-gaga" ? "album" : "artist", title: "Lady Gaga", artist: "", artistId: "",
        subtitle: "", meta: "72,4 M", cover, tracks: tracks.slice(0, 2), shelves: [],
      } });
    }
    return route.continue();
  });

  await waitForApp(page);
  await page.getByRole("button", { name: "Abrir Lady Gaga", exact: true }).click();
  const hero = page.locator('[data-artist-spotlight="lady-gaga"]');
  await expect(hero.getByRole("heading", { name: "Lady Gaga", exact: true })).toBeVisible();
  await expect(hero.getByText("Mother Monster", { exact: true })).toBeVisible();
  await expect(hero.getByText(/verificada|72,4/)).toHaveCount(0);
  await expect(hero.locator("img")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("lady-gaga.png") });

  await page.setViewportSize({ width: 430, height: 850 });
  await expect(hero.getByRole("button", { name: "Aleatorio", exact: true })).toBeVisible();
  await expect.poll(() => page.locator("#main-content").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await hero.getByRole("button", { name: "Reproducir", exact: true }).click();
  await expect.poll(() => page.locator("audio[data-stefani-player]").evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0);

  for (const link of ["Abrir Homenaje a Lady Gaga", "Abrir Álbum de Lady Gaga"]) {
    await page.getByRole("button", { name: "Retroceder", exact: true }).click();
    await page.getByRole("button", { name: link, exact: true }).click();
    await expect(page.getByRole("heading", { name: "Lady Gaga", exact: true, level: 1 })).toBeVisible();
    await expect(hero).toHaveCount(0);
  }
});

test("opens playlists from the sidebar and filters without changing the queue order", async ({ page }) => {
  const name = "Discos " + Date.now();
  await waitForApp(page);
  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  const add = async (track: string, create: boolean, playlistName = name) => {
    const row = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Reproducir " + track }) });
    await row.getByRole("button", { name: "Agregar a una lista" }).click();
    const dialog = page.getByRole("dialog", { name: "Agregar a una lista" });
    if (create) {
      await dialog.getByLabel("Nueva lista").fill(playlistName);
      await dialog.getByRole("button", { name: "Crear y agregar" }).click();
    } else {
      await dialog.getByRole("button", { name: new RegExp(playlistName) }).click();
    }
    await expect(dialog.getByRole("status").filter({hasText: "Canción añadida."})).toBeVisible();
    await dialog.getByRole("button", {name:"Listo", exact:true}).click();
    await expect(dialog).toBeHidden();
  };
  await add("Paper Boats", true);
  await add("Midnight Signals", false);
  const secondName = "Coleccion " + Date.now();
  await add("Paper Boats", true, secondName);
  const secondShortcut = page.getByRole("button", { name: "Abrir lista " + secondName });
  const shortcut = page.getByRole("button", { name: "Abrir lista " + name });
  await shortcut.click();
  await expect(shortcut).toHaveAttribute("aria-current", "location");
  const list = page.getByRole("list", { name: "Canciones de la lista" });
  await expect(list.getByRole("listitem")).toHaveCount(2);
  const input = page.getByRole("searchbox", { name: "Buscar en esta lista" });
  await input.fill("MIDNIGHT");
  await expect(list.getByRole("listitem")).toHaveCount(1);
  await expect(list.getByText("Midnight Signals")).toBeVisible();
  await expect(list.getByText("Paper Boats")).toHaveCount(0);
  await input.clear();
  await expect(list.getByRole("listitem")).toHaveCount(2);
  await expect(list.getByRole("listitem").first().getByText("Paper Boats")).toBeVisible();
  await expect(page.locator(".stage-workspace .app-playerbar")).toHaveCount(0);
  await expect(page.locator(".app-playerbar")).toHaveCount(1);
  const sort = page.getByRole("combobox", { name: "Orden de la lista" });
  await sort.focus();
  await sort.press("Enter");
  const options = page.getByRole("listbox");
  await expect(options).toBeVisible();
  await expect(page.locator("[data-stefani-select]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sort).toBeFocused();
  await sort.click();
  await options.getByRole("option", { name: "Recientes primero" }).click();
  await expect(list.getByRole("listitem").first()).toContainText("Midnight Signals");
  await sort.click();
  await options.getByRole("option", { name: "Antiguas primero" }).click();
  await expect(list.getByRole("listitem").first()).toContainText("Paper Boats");
  await sort.click();
  await options.getByRole("option", { name: /T.tulo/ }).click();
  await expect(list.getByRole("listitem").first()).toContainText("Midnight Signals");
  await secondShortcut.click();
  await expect(sort).toContainText("Manual");
  await sort.click();
  await options.getByRole("option", { name: "Antiguas primero" }).click();

  await page.reload();
  await waitForApp(page);
  await secondShortcut.click();
  await expect(sort).toContainText("Antiguas primero");
  await shortcut.click();
  await expect(sort).toContainText(/T.tulo/);
  await expect(list.getByRole("listitem").first()).toContainText("Midnight Signals");

  await sort.click();
  await options.getByRole("option", { name: "Manual" }).click();
  await page.reload();
  await waitForApp(page);
  await shortcut.click();
  await expect(sort).toContainText("Manual");
  await expect(list.getByRole("listitem").first()).toContainText("Paper Boats");
});

test("plays a playlist on shuffle and saves, clears and deletes it from its menu", async ({ page }) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  const name = "Portadas " + Date.now();
  for (const [i, track] of ["Paper Boats", "Midnight Signals"].entries()) {
    const row = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Reproducir " + track }) });
    await row.getByRole("button", { name: "Agregar a una lista" }).click();
    const dialog = page.getByRole("dialog", { name: "Agregar a una lista" });
    if (i === 0) {
      await dialog.getByLabel("Nueva lista").fill(name);
      await dialog.getByRole("button", { name: "Crear y agregar" }).click();
    } else {
      await dialog.getByRole("button", { name: new RegExp(name) }).click();
    }
    await expect(dialog.getByRole("status").filter({hasText: "Canción añadida."})).toBeVisible();
    await dialog.getByRole("button", {name:"Listo", exact:true}).click();
    await expect(dialog).toBeHidden();
  }
  const link = page.getByRole("button", { name: "Abrir lista " + name });
  await link.click();
  const header = page.locator("header.collection-header");
  await header.getByRole("button", { name: "Aleatorio" }).click();
  await expect(page.getByRole("button", { name: /Desactivar reproducci.n aleatoria/ })).toBeVisible();
  await page.getByRole("button", { name: /Cola de reproducci.n/ }).click();
  const queue = page.getByRole("complementary", { name: "Cola", exact: true });
  await expect(queue.getByText("Paper Boats", { exact: true })).toBeVisible();
  await expect(queue.getByText("Midnight Signals", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Cola de reproducci.n/ }).click();
  await header.getByRole("button", { name: "Reproducir", exact: true }).click();
  await expect(page.getByRole("button", { name: /Activar reproducci.n aleatoria/ })).toBeVisible();

  const menu = header.getByRole("button", { name: "Opciones de la lista" });
  const edit = async () => {
    await menu.click();
    await page.getByRole("menuitem", { name: "Editar lista" }).click();
    const dialog = page.getByRole("dialog", { name: "Editar lista" });
    await expect(dialog).toBeVisible();
    return dialog;
  };
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 24;
    canvas.height = 16;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#617839";
    context.fillRect(0, 0, 24, 16);
    return canvas.toDataURL().split(",")[1];
  });
  const dialog = await edit();
  await dialog.getByLabel("Elegir imagen de portada").setInputFiles({ name: "cover.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await expect(dialog.locator('img[src^="data:image/jpeg"]')).toBeVisible();
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await expect(dialog).toBeHidden();
  await waitForApp(page);
  await link.click();
  const cover = header.locator('img[src^="data:image/jpeg"]');
  await expect(cover).toBeVisible();
  await expect.poll(() => cover.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(384);
  await expect(link.locator('img[src^="data:image/jpeg"]')).toHaveCount(1);
  await edit();
  await dialog.getByRole("button", { name: /Usar portada autom.tica/ }).click();
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await expect(cover).toHaveCount(0);
  await menu.click();
  await page.getByRole("menuitem", { name: "Eliminar lista" }).click();
  const deletion = page.getByRole("dialog", { name: "Eliminar lista" });
  await deletion.getByRole("button", { name: "Cancelar" }).click();
  await expect(link).toBeVisible();
  await menu.click();
  await page.getByRole("menuitem", { name: "Eliminar lista" }).click();
  await deletion.getByRole("button", { name: "Eliminar definitivamente" }).click();
  await expect(link).toHaveCount(0);
});

test("shares the listening room surface and heading rhythm across its side panels", async ({ page }, testInfo) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Reproducir Paper Boats" }).click();
  const workspace = page.locator(".stage-workspace");
  const pane = workspace.locator(".app-side-panel");
  await expect(pane.getByRole("complementary", { name: "Letra", exact: true })).toBeVisible();
  await expect(pane.getByRole("heading", { name: "Letra", exact: true })).toHaveCount(0);
  await expect(pane.getByText("Traducción automática")).toHaveCount(0);
  await expect(pane.locator("[data-line-id]").first()).toBeVisible();

  const readSurface = () => pane.locator("aside").evaluate((el) => ({
    wrapper: getComputedStyle(el.parentElement!).backgroundColor,
    fill: getComputedStyle(el).backgroundImage,
  }));
  const lyricSurface = await readSurface();
  expect(lyricSurface.wrapper).toBe("rgba(0, 0, 0, 0)");
  expect(lyricSurface.fill).toContain("linear-gradient");
  await page.screenshot({ path: testInfo.outputPath("panel-letra.png") });

  await page.getByRole("button", { name: "Cola de reproducción" }).click();
  await expect(pane.getByRole("heading", { name: "Cola", exact: true })).toBeVisible();
  expect(await readSurface()).toEqual(lyricSurface);
  await pane.getByRole("button", { name: "Volver a la letra" }).click();
  await page.getByRole("button", { name: "Acerca de esta canción" }).click();
  await expect(pane.getByRole("heading", { name: "Acerca de esta canción", exact: true })).toBeVisible();
  expect(await readSurface()).toEqual(lyricSurface);
  await expect(workspace.locator(".app-playerbar")).toHaveCount(0);
});

test("previews window materials continuously across the main shell and keeps solid opaque", async ({ page }) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Reproducir Paper Boats", exact: true }).click();
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  const options = page.getByRole("group", { name: "Efecto de ventana" });
  const chrome = [".app-titlebar", ".app-sidebar", "#main-content", ".app-side-panel", ".app-playerbar"];
  for (const [name, mode] of [["Mica", "mica"], ["Acrílico", "acrylic"], ["Transparente", "transparent"]]) {
    await options.getByRole("button", { name, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-window-effect", mode);
    const colors = await page.evaluate((selectors) => selectors.map((selector) =>
      getComputedStyle(document.querySelector(selector)!).backgroundColor), chrome);
    expect(colors).toEqual(chrome.map(() => "rgba(0, 0, 0, 0)"));
    expect(await page.locator(".app-shell").evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe("rgb(7, 8, 10)");
  }
  await options.getByRole("button", { name: "Sólida", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-window-effect", "solid");
  expect(await page.locator(".app-shell").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(7, 8, 10)");
});

test("centers desktop search and saves the transparency applied to the whole shell", async ({ page }) => {
  await waitForApp(page);
  const search = page.getByRole("combobox", { name: "Buscar canciones" });
  const header = page.locator(".app-titlebar");
  const midpoint = async () => {
    const input = (await search.boundingBox())!;
    const bar = (await header.boundingBox())!;
    return Math.abs(input.x + input.width / 2 - bar.x - bar.width / 2);
  };
  expect(await midpoint()).toBeLessThan(2);
  await page.setViewportSize({ width: 1024, height: 760 });
  expect(await midpoint()).toBeLessThan(2);

  const settings = page.getByRole("button", { name: "Ajustes", exact: true });
  await settings.click();
  const control = page.getByRole("slider", { name: "Transparencia" });
  await expect(control).toHaveCount(0);
  await page.getByRole("button", { name: "Transparente", exact: true }).click();
  await expect(control).toHaveValue("24");
  await control.fill("46");
  await expect(control).toHaveAttribute("aria-valuetext", "46 por ciento");
  const fill = () => page.locator(".app-shell").evaluate((s) => getComputedStyle(s).backgroundColor);
  expect(await fill()).toMatch(/0\.54\)/);
  await page.getByRole("button", { name: "Guardar cambios", exact: true }).click();
  await expect(page.getByRole("button", { name: "Guardar cambios", exact: true })).toBeDisabled();
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.windowEffect === "transparent");
  await settings.click();
  await expect(control).toHaveValue("46");
  await control.fill("0");
  expect(await fill()).not.toMatch(/0\.54\)/);
  await page.getByRole("button", { name: "Inicio", exact: true }).click();
  expect(await fill()).toMatch(/0\.54\)/);
});

test("navigates back and forward across an artist, album and library without a forced Home jump", async ({ page }) => {
  const item = (title: string, id: string, artist = false) => ({
    title, subtitle: artist ? "Artista" : "Álbum", cover: "", artist: "",
    videoId: "", listId: artist ? "" : id, artistId: artist ? id : "",
  });
  await page.route("**/wails/runtime", async (route) => {
    const args = route.request().postDataJSON()?.args;
    if (args?.methodID === 2874917745) return route.fulfill({ json: [ {
      title: "Para escuchar", items: [item("Artista de prueba", "test-artist", true), item("Álbum inaccesible", "inaccessible")],
    } ] });
    if (args?.methodID === 3916917430) {
      const id = args.args[0];
      await new Promise((resolve) => setTimeout(resolve, 320));
      if (id === "inaccessible") return route.fulfill({ status: 422, body: "No disponible" });
      return route.fulfill({ json: {
        id, kind: id === "test-artist" ? "artist" : "album",
        title: id === "test-artist" ? "Artista de prueba" : "Álbum interior",
        artist: "", artistId: "", subtitle: "", meta: "", cover: "", tracks: [],
        shelves: id === "test-artist" ? [{ title: "Álbumes", items: [item("Álbum interior", "inner-album")] }] : [],
      } });
    }
    return route.continue();
  });
  await waitForApp(page);
  const back = page.getByRole("button", { name: "Retroceder", exact: true });
  const forward = page.getByRole("button", { name: "Avanzar", exact: true });
  await expect(back).toBeDisabled();
  await expect(forward).toBeDisabled();
  await page.getByRole("button", { name: "Abrir Artista de prueba" }).click();
  await expect(page.getByRole("heading", { name: "Abriendo", exact: true })).toHaveCount(0);
  await expect(back).toBeEnabled();
  await page.getByRole("button", { name: "Abrir Álbum interior" }).click();
  await expect(page.getByRole("heading", { name: "Álbum interior", level: 1 })).toBeVisible();
  await back.click();
  await expect(page.getByRole("heading", { name: "Artista de prueba", level: 1 })).toBeVisible();
  await forward.click();
  await expect(page.getByRole("heading", { name: "Álbum interior", level: 1 })).toBeVisible();
  await back.click();
  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Biblioteca", level: 1 })).toBeVisible();
  await expect(forward).toBeDisabled();
  await back.click();
  await expect(page.getByRole("heading", { name: "Artista de prueba", level: 1 })).toBeVisible();
  await back.click();
  await page.getByRole("button", { name: "Abrir Álbum inaccesible" }).click();
  await expect(page.getByText("No se pudo abrir", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Inicio", level: 1 })).toHaveCount(0);
  await back.click();
  await expect(page.getByRole("heading", { name: "Inicio", level: 1 })).toBeVisible();
});

test("replaces carousel scrollbars with circular controls and keeps horizontal input", async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/wails/runtime", (route) => {
    if (route.request().postDataJSON()?.args?.methodID !== 2874917745) return route.continue();
    const card = (i: number) => ({ title: "Portada " + i, subtitle: "Álbum", artist: "",
      cover: "", videoId: "", listId: "test-rail-" + i, artistId: "" });
    return route.fulfill({ json: [
      { title: "Banda larga", items: Array.from({ length: 12 }, (_, i) => card(i)) },
      { title: "Banda corta", items: [card(20), card(21)] },
    ] });
  });
  await waitForApp(page);
  const rail = page.getByRole("list", { name: "Banda larga", exact: true });
  const position = () => rail.evaluate((el) => el.scrollLeft);
  const back = page.getByRole("button", { name: "Anterior: Banda larga", exact: true });
  const next = page.getByRole("button", { name: "Siguiente: Banda larga", exact: true });
  await expect(back).toBeDisabled();
  await expect(next).toBeEnabled();
  await expect(page.getByRole("button", { name: "Siguiente: Banda corta", exact: true })).toHaveCount(0);
  expect(await rail.evaluate((el) => getComputedStyle(el).scrollbarWidth)).toBe("none");
  expect(await next.evaluate((el) => getComputedStyle(el).borderRadius)).toBe("50%");
  await page.screenshot({ path: testInfo.outputPath("carruseles.png") });
  await next.click();
  await expect.poll(position).toBeGreaterThan(0);
  await expect(back).toBeEnabled();
  await back.click();
  await expect.poll(position).toBe(0);
  await rail.focus();
  await rail.press("End");
  await expect(next).toBeDisabled();
  await rail.press("Home");
  await expect(back).toBeDisabled();
  await rail.hover();
  await page.mouse.wheel(420, 0);
  await expect.poll(position).toBeGreaterThan(0);
});

test("places the window buttons against the right edge and shows the real restore state", async ({ page }) => {
  let maximised = false;
  await page.route("**/wails/runtime", async (route) => {
    const body = route.request().postDataJSON();
    if (body?.args?.methodID === 3259567964) {
      const response = await route.fetch();
      const data = await response.json();
      return route.fulfill({ response, json: { ...data, app: { ...data.app, desktop: true } } });
    }
    if (body?.object === 6 && body.method === 14) {
      return route.fulfill({ contentType: "application/json", body: JSON.stringify(maximised) });
    }
    if (body?.args?.methodID === 4112979021) {
      maximised = !maximised;
      return route.fulfill({ json: null });
    }
    return route.continue();
  });
  await waitForApp(page);
  const header = page.locator(".app-titlebar");
  const close = page.getByRole("button", { name: "Cerrar", exact: true });
  const box = (await close.boundingBox())!;
  const bar = (await header.boundingBox())!;
  expect(Math.abs(box.x + box.width - bar.x - bar.width)).toBeLessThan(1);
  expect(Math.abs(box.y - bar.y)).toBeLessThan(1);
  const maximise = page.getByRole("button", { name: "Maximizar", exact: true });
  const restore = page.getByRole("button", { name: "Restaurar ventana", exact: true });
  await maximise.click();
  await expect(restore.locator("svg.lucide-copy")).toBeVisible();
  await restore.click();
  await expect(maximise.locator("svg.lucide-square")).toBeVisible();
  await header.dblclick({ position: { x: 240, y: 19 } });
  await expect.poll(() => maximised).toBe(true);
  // The browser fixture does not resize a real desktop window.
  await page.evaluate(() => window.dispatchEvent(new Event("resize")));
  await expect(restore).toBeVisible();
  maximised = false;
  await page.evaluate(() => window.dispatchEvent(new Event("resize")));
  await expect(maximise).toBeVisible();
});

test("announces a new release once, with notes and the installed version in Settings", async ({ page }) => {
  let installs = 0;
  const release = { current: "v1.0.67", latest: "v1.0.68", available: true, ready: false, storeManaged: false,
    url: "https://github.com/LuiisDev21/stefani/releases/tag/v1.0.68", detail: "Hay una versión nueva",
    notes: "### Reproducción\n- Prioriza el audio de estudio.\n- <strong>Texto recibido</strong>\n\n### Apariencia\n- Seis vistas previas para los temas.",
  };
  await page.route("**/wails/runtime", async (route) => {
    const id = route.request().postDataJSON()?.args?.methodID;
    if (id === 3259567964) {
      const response = await route.fetch();
      const data = await response.json();
      return route.fulfill({ response, json: { ...data, app: { ...data.app, desktop: true, version: release.current } } });
    }
    if (id === 1322852020) return route.fulfill({ json: release });
    if (id === 3410966381) { installs++; return route.fulfill({ json: { ...release, ready: true } }); }
    return route.continue();
  });
  await page.goto("/");
  const dialog = page.getByRole("dialog", { name: "Stefani v1.0.68 disponible" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("heading", { name: "Reproducción" })).toBeVisible();
  await expect(dialog.getByText("Prioriza el audio de estudio.")).toBeVisible();
  await expect(dialog.getByText("<strong>Texto recibido</strong>", { exact: true })).toBeVisible();
  expect(installs).toBe(0);
  await dialog.getByRole("button", { name: "Ahora no" }).click();
  await expect(page.getByRole("heading", { name: "Inicio" })).toBeVisible();

  await page.reload();
  const badge = page.getByRole("button", { name: "Nueva versión: v1.0.68" });
  await expect(badge).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await badge.click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Ahora no" }).click();
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  await page.getByRole("button", { name: "Acerca de", exact: true }).click();
  await expect(page.getByText("Versión instalada: v1.0.67", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ver novedades", exact: true }).click();
  await expect(dialog.getByText("Seis vistas previas para los temas.")).toBeVisible();
  await dialog.getByRole("button", { name: "Actualizar", exact: true }).click();
  await expect.poll(() => installs).toBe(1);
});

test("starts the next local track during crossfade and keeps its running position", async ({ page }) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  await page.getByRole("navigation", { name: "Secciones de ajustes" }).getByRole("button", { name: "Audio", exact: true }).click();
  const effect = page.getByRole("switch", { name: "Fundido entre canciones" });
  if (await effect.getAttribute("aria-checked") !== "true") await effect.click();
  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  const tracks = page.getByRole("list", { name: "Canciones", exact: true });
  await tracks.getByRole("button", { name: "Reproducir Paper Boats" }).click();
  const audio = page.locator("audio[data-stefani-player]");
  await expect.poll(() => audio.evaluate((node: HTMLAudioElement) => node.readyState)).toBeGreaterThanOrEqual(3);
  await audio.evaluate((node: HTMLAudioElement) => { node.currentTime = node.duration - 5.4; });
  const from = await audio.evaluate((node: HTMLAudioElement) => node.currentSrc);
  await expect.poll(() => page.locator("audio:not([data-stefani-player])").evaluateAll(nodes =>
    nodes.some(node => !(node as HTMLAudioElement).paused && (node as HTMLAudioElement).currentTime > .1)), { timeout: 6500 }).toBe(true);
  await expect.poll(() => audio.evaluate((node: HTMLAudioElement) => node.currentSrc), { timeout: 6500 }).not.toBe(from);
  await expect.poll(() => audio.evaluate((node: HTMLAudioElement) => node.currentTime)).toBeGreaterThan(1);
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  await page.getByRole("navigation", { name: "Secciones de ajustes" }).getByRole("button", { name: "Audio", exact: true }).click();
  await effect.click();
});

test("universal playlist picker searches and toggles memberships without losing the current view", async ({ page }) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  const row = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Reproducir Paper Boats", exact: true }) });
  const trigger = row.getByRole("button", { name: "Agregar a una lista", exact: true });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Agregar a una lista" });
  const stamp = Date.now().toString();
  const one = "Tarde " + stamp;
  const two = "Noche " + stamp;
  for (const name of [one, two]) {
    await dialog.getByLabel("Nueva lista").fill(name);
    await dialog.getByRole("button", { name: "Crear y agregar" }).click();
    await expect(dialog.getByRole("button", { name: new RegExp(name) })).toHaveAttribute("aria-pressed", "true");
    await expect(dialog.getByRole("button", { name: "Crear y agregar" })).toBeDisabled();
  }
  const query = dialog.getByRole("searchbox", {name: "Buscar listas"});
  await query.fill(two);
  await expect(dialog.getByRole("button", {name: new RegExp(one)})).toHaveCount(0);
  const target = dialog.getByRole("button", {name: new RegExp(two)});
  await target.click();
  await expect(dialog.getByRole("status").filter({hasText:"Canción retirada"})).toBeVisible();
  await expect(target).toHaveAttribute("aria-pressed","false");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  await trigger.press("Shift+F10");
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button",{name:new RegExp(one)})).toHaveAttribute("aria-pressed","true");
  await expect(dialog.getByRole("button",{name:new RegExp(two)})).toHaveAttribute("aria-pressed","false");
  await dialog.getByRole("button",{name:"Listo",exact:true}).click();
  await page.getByRole("button",{name:"Abrir lista " + one,exact:true}).click();
  await expect(page.getByRole("list",{name:"Canciones de la lista"}).getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("list",{name:"Canciones de la lista"})).toContainText("Paper Boats");
});

test("polished surfaces keep keyboard actions and small windows usable", async ({ page }, testInfo) => {
  await waitForApp(page);
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  await page.getByRole("button", { name: "Paradise", exact: true }).click();
  await page.getByRole("button", { name: "Inicio", exact: true }).click();
  await page.screenshot({ path: testInfo.outputPath("polished-home.png"), animations: "disabled" });
  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  const row = page.locator(".stage-track-row").filter({ has: page.getByRole("button", { name: "Reproducir Paper Boats", exact: true }) });
  const play = row.getByRole("button", { name: "Reproducir Paper Boats", exact: true });
  const add = row.getByRole("button", { name: "Agregar a una lista", exact: true });
  await page.mouse.move(5, 5);
  await play.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(play).toBeFocused();
  await expect(add).toHaveCSS("opacity", "1");
  await expect(play).toHaveCSS("outline-style", "solid");
  await page.screenshot({ path: testInfo.outputPath("polished-library.png"), animations: "disabled" });
  await play.press("Shift+F10");
  const dialog = page.getByRole("dialog", { name: "Agregar a una lista" });
  await expect(dialog).toBeVisible();
  await page.setViewportSize({ width: 420, height: 480 });
  const bounds = await dialog.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.y).toBeGreaterThanOrEqual(0);
  expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(481);
  const title = "Prueba visual " + Date.now();
  await dialog.getByLabel("Nueva lista").fill(title);
  await dialog.getByRole("button", { name: "Crear y agregar" }).click();
  await expect(dialog.getByRole("button", { name: new RegExp(title) })).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: testInfo.outputPath("polished-picker-compact.png"), animations: "disabled" });
  await dialog.getByRole("button", { name: "Listo", exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Abrir lista " + title, exact: true }).click();
  await expect(page.locator(".stage-playlist-row")).toHaveCount(1);
  await page.screenshot({ path: testInfo.outputPath("polished-playlist.png"), animations: "disabled" });
  await page.setViewportSize({ width: 420, height: 800 });
  await expect.poll(() => page.locator("#main-content").evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expect(page.locator(".stage-playlist-actions")).toHaveCSS("opacity", "1");
  const sleeve = page.locator(".collection-cover .sleeve-fallback-title");
  await expect(sleeve).toBeVisible();
  expect(await sleeve.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeLessThan(20);
  await page.screenshot({ path: testInfo.outputPath("polished-playlist-compact.png"), animations: "disabled" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Reproducir Paper Boats", exact: true }).click();
  await expect(page.locator("aside[data-lyrics-state]")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("polished-lyrics.png"), animations: "disabled" });
  await page.getByRole("button", { name: "Cola de reproducción" }).click();
  await expect(page.locator(".queue-panel")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("polished-queue.png"), animations: "disabled" });
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  await page.getByRole("button", { name: "Claro", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-stefani-theme", "papel");
  await page.screenshot({ path: testInfo.outputPath("polished-settings-light.png"), animations: "disabled" });
  await page.getByLabel("Buscar canciones").fill("paper boats");
  await expect(page.getByRole("listbox", { name: "Resultados de búsqueda" }).getByRole("option", { name: /Paper Boats/ }).first()).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("polished-search-light.png"), animations: "disabled" });
});
