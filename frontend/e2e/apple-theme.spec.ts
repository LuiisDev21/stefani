import { expect, test, type Locator, type Page } from "@playwright/test";

async function waitForApp(page: Page) {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Inicio" })).toBeVisible();
}

async function openAppearance(page: Page) {
  await page.getByRole("button", { name: "Ajustes", exact: true }).click();
  await page
    .getByRole("navigation", { name: "Secciones de ajustes" })
    .getByRole("button", { name: "Apariencia", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: "Apariencia", exact: true })).toBeVisible();
  return page.getByRole("group", { name: "Tema", exact: true });
}

async function expectNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector("#main-content") as HTMLElement;
    return {
      document: document.documentElement.scrollWidth - window.innerWidth,
      main: main.scrollWidth - main.clientWidth,
    };
  });
  expect(overflow.document).toBeLessThanOrEqual(1);
  expect(overflow.main).toBeLessThanOrEqual(1);
}

async function focusWithKeyboard(page: Page, target: Locator) {
  await target.focus();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(target).toBeFocused();
  return target.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      style: style.outlineStyle,
      width: parseFloat(style.outlineWidth),
      color: style.outlineColor,
    };
  });
}

test("selects Apple, applies its tokens, survives offline/reload and exposes focus/active cues", async ({ page }, testInfo) => {
  await waitForApp(page);
  const external: string[] = [];
  page.on("request", (request) => {
    try {
      const url = new URL(request.url());
      if (["http:", "https:"].includes(url.protocol) && !["127.0.0.1", "localhost"].includes(url.hostname)) {
        external.push(request.url());
      }
    } catch { /* Ignore non-URL requests such as data: or wails:. */ }
  });

  const gallery = await openAppearance(page);
  const apple = gallery.getByRole("button", { name: "Apple", exact: true });
  await expect(apple).toBeVisible();
  await expect(gallery.getByRole("button")).toHaveCount(7);
  await expect(page.getByRole("region", { name: /Selecci.n del desarrollador/ }).getByRole("button", { name: "Apple", exact: true })).toHaveCount(0);

  const switchStarted = Date.now();
  await apple.click();
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-stefani-theme", "apple");
  expect(Date.now() - switchStarted).toBeLessThan(1000);
  await expect(html).toHaveAttribute("data-stefani-accent", "theme");
  await expect(apple).toHaveAttribute("aria-pressed", "true");
  await expect(apple.locator(".theme-applied")).toBeVisible();
  expect(await html.evaluate((el) => getComputedStyle(el).getPropertyValue("--color-bg").trim())).toBe("#0f0f10");
  expect(parseFloat(await apple.evaluate((el) => getComputedStyle(el).borderTopLeftRadius))).toBeLessThan(40);

  const ring = await focusWithKeyboard(page, apple);
  expect(ring.style).toBe("solid");
  expect(ring.width).toBeGreaterThanOrEqual(2);
  await page.screenshot({ path: testInfo.outputPath("apple-settings.png"), animations: "disabled" });

  await page.context().setOffline(true);
  const firstSwitch = Date.now();
  await gallery.getByRole("button", { name: "Medianoche", exact: true }).click();
  await expect(html).toHaveAttribute("data-stefani-theme", "medianoche");
  expect(Date.now() - firstSwitch).toBeLessThan(1000);
  const backSwitch = Date.now();
  await gallery.getByRole("button", { name: "Apple", exact: true }).click();
  await expect(html).toHaveAttribute("data-stefani-theme", "apple");
  expect(Date.now() - backSwitch).toBeLessThan(1000);
  await page.context().setOffline(false);
  await page.waitForTimeout(250);
  expect(external).toEqual([]);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Inicio" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-stefani-theme", "apple");
  const reloadedGallery = await openAppearance(page);
  await expect(reloadedGallery.getByRole("button", { name: "Apple", exact: true })).toHaveAttribute("aria-pressed", "true");
  await reloadedGallery.getByRole("button", { name: "Oscuro", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-stefani-theme", "stefani");
});

test("keeps Apple surfaces, player and lyrics usable across desktop window sizes", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => window.localStorage.setItem("stefani.theme", "apple"));
  await waitForApp(page);
  await expect(page.locator("html")).toHaveAttribute("data-stefani-theme", "apple");
  // The sidebar already owns these destinations, so Home opens on real music.
  await expect(page.locator(".stage-filter-row")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Accesos rápidos" })).toHaveCount(0);
  await expect(page.locator(".stage-home-library .stage-track-row").first()).toBeVisible();

  await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
  const player = page.locator("footer.app-playerbar");
  await expect(player).toBeVisible();
  const pill = player.locator(".transport-layout");
  const capsule = await pill.evaluate((el) => {
    const style = getComputedStyle(el);
    return {
      radius: parseFloat(style.borderTopLeftRadius),
      border: parseFloat(style.borderTopWidth),
      background: style.backgroundColor,
      shadow: style.boxShadow,
    };
  });
  expect(capsule.radius).toBeGreaterThanOrEqual(20);
  expect(capsule.radius).toBeGreaterThanOrEqual(9999);
  expect(capsule.border).toBe(1);
  expect(capsule.background).not.toBe("rgba(0, 0, 0, 0)");
  expect(capsule.shadow).toContain("48px");
  expect(capsule.shadow).toContain("0.35");
  const wrapper = await player.evaluate((el) => {
    const style = getComputedStyle(el);
    return { position: style.position, background: style.backgroundColor };
  });
  expect(wrapper.position).toBe("absolute");
  expect(wrapper.background).toBe("rgba(0, 0, 0, 0)");
  await expect(player.locator(".transport-album")).toContainText("Demo Sessions");

  const play = player.locator("button.transport-play");
  await expect(play.locator("svg")).toBeVisible();
  const playColors = await play.evaluate((el) => {
    const style = getComputedStyle(el);
    return { color: style.color, background: style.backgroundColor };
  });
  expect(playColors.color).not.toBe(playColors.background);
  await play.hover();
  expect(await play.evaluate((el) => getComputedStyle(el).color)).toBe(playColors.color);

  const panel = page.locator("aside[data-lyrics-state]");
  await expect(panel).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("apple-home.png"), animations: "disabled" });

  await page.locator(".stage-home-library .stage-track-row").first().click({ button: "right" });
  const contextPicker = page.getByRole("dialog", { name: "Agregar a una lista" });
  await expect(contextPicker).toBeVisible();
  await contextPicker.getByRole("button", { name: "Listo", exact: true }).click();
  await expect(contextPicker).toBeHidden();

  const add = player.getByRole("button", { name: "Agregar a una lista" });
  await add.click();
  const picker = page.getByRole("dialog", { name: "Agregar a una lista" });
  const playlistName = `Apple ${Date.now().toString().slice(-4)}`;
  await picker.getByLabel("Nueva lista").fill(playlistName);
  await picker.getByRole("button", { name: "Crear y agregar" }).click();
  await expect(picker.getByRole("button", { name: new RegExp(playlistName) })).toHaveAttribute("aria-pressed", "true");
  await picker.getByRole("button", { name: "Listo", exact: true }).click();
  await expect(picker).toBeHidden();

  const toast = page.getByRole("status").filter({ hasText: playlistName }).first();
  await expect(toast).toBeVisible();
  expect(await toast.locator("> div").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(44, 44, 48)");

  await page.getByRole("button", { name: "Abrir lista " + playlistName, exact: true }).click();
  await expect(page.locator(".stage-playlist-row")).toHaveCount(1);
  await expect(page.locator(".stage-playlist-tablehead")).toBeVisible();
  await expect(page.locator(".stage-playlist-tablehead")).toContainText("Álbum");
  await page.screenshot({ path: testInfo.outputPath("apple-playlist.png"), animations: "disabled" });

  const dismissToast = page.getByRole("button", { name: "Cerrar aviso" });
  if (await dismissToast.count()) await dismissToast.click();

  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Biblioteca", level: 1 })).toBeVisible();
  await expect(page.locator(".stage-track-row").first()).toBeVisible();

  for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1080]] as const) {
    await page.setViewportSize({ width, height });
    await page.getByRole("button", { name: "Inicio", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Inicio", level: 1 })).toBeVisible();
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath(`apple-home-${width}x${height}.png`), animations: "disabled" });
    const box = await player.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
    expect(box!.y + box!.height).toBeLessThanOrEqual(height + 1);
    const sidebar = await page.locator("aside[aria-label=\"Navegación principal\"]").boundingBox();
    expect(sidebar).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(sidebar!.x + sidebar!.width);
    expect(sidebar!.y + sidebar!.height).toBeGreaterThanOrEqual(height - 2);
    const leftGap = box!.x - (sidebar!.x + sidebar!.width);
    expect(leftGap).toBeGreaterThanOrEqual(12);
    expect(leftGap).toBeLessThanOrEqual(20);
    const bottomGap = height - (box!.y + box!.height);
    expect(bottomGap).toBeGreaterThanOrEqual(12);
    expect(bottomGap).toBeLessThanOrEqual(20);
    const panelBox = await page.locator("aside[data-lyrics-state]").boundingBox();
    if (panelBox) {
      expect(box!.x + box!.width).toBeLessThanOrEqual(panelBox.x + 1);
      const rightGap = panelBox.x - (box!.x + box!.width);
      expect(rightGap).toBeGreaterThanOrEqual(12);
      expect(rightGap).toBeLessThanOrEqual(20);
      const pillBox = await pill.boundingBox();
      expect(pillBox).not.toBeNull();
      expect(pillBox!.x + pillBox!.width).toBeLessThanOrEqual(panelBox.x + 1);
    }
    expect(await pill.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);

    await page.getByRole("button", { name: "Abrir lista " + playlistName, exact: true }).click();
    await expect(page.locator(".stage-playlist-row")).toHaveCount(1);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath(`apple-playlist-${width}x${height}.png`), animations: "disabled" });

    await openAppearance(page);
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ path: testInfo.outputPath(`apple-settings-${width}x${height}.png`), animations: "disabled" });

    await page.getByRole("button", { name: "Abrir modo inmersivo" }).click();
    const immersiveAtSize = page.getByRole("dialog", { name: "Modo inmersivo" });
    await expect(immersiveAtSize).toBeVisible();
    await page.waitForTimeout(150);
    await page.screenshot({ path: testInfo.outputPath(`apple-immersive-${width}x${height}.png`), animations: "disabled" });
    await page.keyboard.press("Escape");
    await expect(immersiveAtSize).toBeHidden();
    await page.getByRole("button", { name: "Inicio", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Inicio", level: 1 })).toBeVisible();
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Abrir modo inmersivo" }).click();
  const immersive = page.getByRole("dialog", { name: "Modo inmersivo" });
  await expect(immersive).toBeVisible();
  await expect(immersive).toHaveCSS("background-color", "rgb(15, 15, 16)");
  expect(await immersive.evaluate((el) => getComputedStyle(el).getPropertyValue("--lyric-emphasis").trim())).toBe("#f5f5f5");
  await expect(immersive.locator("li[data-active=\"true\"]").first()).toBeVisible();
  const activeWord = immersive.locator("li[data-active=\"true\"] .lyric-word[data-active-word=\"true\"]").first();
  await expect(activeWord).toBeAttached();
  const wordGlow = await activeWord.evaluate((el) => ({
    halo: el.hasAttribute("data-halo"),
    shadow: getComputedStyle(el, "::before").textShadow,
  }));
  expect(wordGlow.halo).toBe(true);
  expect(wordGlow.shadow).not.toBe("none");
  expect(await activeWord.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(161, 161, 170)");
  await expect(immersive.locator("canvas")).toHaveCount(0);
  const coverBox = await immersive.locator("[data-sleeve-target]").boundingBox();
  const lyricsBox = await immersive.locator("section[aria-label=\"Letra\"]").boundingBox();
  expect(coverBox).not.toBeNull();
  expect(lyricsBox).not.toBeNull();
  expect(coverBox!.width).toBeGreaterThan(260);
  expect(coverBox!.x + coverBox!.width).toBeLessThan(lyricsBox!.x);
  const topCapsule = await immersive.locator(".immersive-apple-capsule button").boundingBox();
  expect(topCapsule).not.toBeNull();
  expect(topCapsule!.width).toBeGreaterThan(topCapsule!.height);
  await expect(immersive.locator(".immersive-apple-volume")).toBeVisible();
  await page.waitForTimeout(450);
  await page.screenshot({ path: testInfo.outputPath("apple-immersive.png"), animations: "disabled" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const durations = await immersive.locator("li[data-active=\"true\"]").first().evaluate((el) =>
    getComputedStyle(el).transitionDuration,
  );
  expect(parseFloat(durations)).toBeLessThan(0.01);
  await page.keyboard.press("Escape");
  await expect(immersive).toBeHidden();
});

test("covers Apple downloads, autoplay, menus and empty/loading/error states", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("stefani.theme", "apple"));
  await page.route("**/wails/runtime*", async (route) => {
    const body = route.request().postData() ?? "";
    if (body.includes("2431089711")) {
      await route.fulfill({ status: 503, contentType: "text/plain", body: "Sin conexión" });
    } else {
      await route.continue();
    }
  });
  await waitForApp(page);
  await expect(page.locator("html")).toHaveAttribute("data-stefani-theme", "apple");

  await page.getByRole("button", { name: "Biblioteca", exact: true }).click();
  await page.getByRole("button", { name: "Descargas", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Descargas" })).toBeVisible();
  const downloadAlert = page.getByRole("alert");
  await expect(downloadAlert).toContainText("Sin conexión");
  expect(await downloadAlert.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(248, 113, 113)");
  const emptyTitle = page.getByText("Todavía no descargaste canciones");
  await expect(emptyTitle).toBeVisible();
  expect(await emptyTitle.evaluate((el) => getComputedStyle(el).color)).toBe("rgb(245, 245, 245)");
  const closeError = downloadAlert.getByRole("button", { name: "Cerrar" });
  const closeRing = await focusWithKeyboard(page, closeError);
  expect(closeRing.style).toBe("solid");
  expect(closeRing.width).toBeGreaterThanOrEqual(2);
  await closeError.click();
  await expect(page.getByRole("alert")).toHaveCount(0);

  await page.getByRole("button", { name: "Inicio", exact: true }).click();
  await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
  await page.getByRole("button", { name: "Cola de reproducción" }).click();
  const queue = page.locator("aside[aria-label=\"Cola\"]");
  await expect(queue).toBeVisible();
  const autoplay = queue.getByRole("switch", { name: "Reproducción automática" });
  await expect(autoplay).toHaveAttribute("aria-checked", "true");
  const onState = await autoplay.evaluate((el) => ({
    background: getComputedStyle(el).backgroundColor,
  }));
  expect(onState.background).toBe("rgb(30, 215, 96)");
  const onKnob = await autoplay.locator("span").getAttribute("class");
  await autoplay.click();
  await expect(autoplay).toHaveAttribute("aria-checked", "false");
  await expect.poll(async () => autoplay.locator("span").getAttribute("class")).not.toBe(onKnob);
  await expect.poll(async () => autoplay.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(onState.background);
  const offState = await autoplay.evaluate((el) => ({
    background: getComputedStyle(el).backgroundColor,
  }));
  expect(offState.background).not.toBe(onState.background);
  await autoplay.click();
  await expect(autoplay).toHaveAttribute("aria-checked", "true");

  const sidebarPlaylist = page.locator(".app-sidebar button[aria-label^=\"Abrir lista \"]").first();
  await expect(sidebarPlaylist).toBeVisible();
  await sidebarPlaylist.click();
  const order = page.locator(".stefani-select-trigger").first();
  await expect(order).toBeVisible();
  expect(parseFloat(await order.evaluate((el) => getComputedStyle(el).borderTopLeftRadius))).toBeGreaterThan(100);
  const triggerRing = await focusWithKeyboard(page, order);
  expect(triggerRing.style).toBe("solid");
  expect(triggerRing.width).toBeGreaterThanOrEqual(2);
  await page.keyboard.press("Enter");
  const selectContent = page.locator(".stefani-select-content");
  await expect(selectContent).toBeVisible();
  expect(await selectContent.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(33, 33, 36)");
  const highlightedOption = selectContent.locator("[role=\"option\"][data-highlighted]").first();
  await expect(highlightedOption).toBeVisible();
  const optionRing = await highlightedOption.evaluate((el) => {
    const style = getComputedStyle(el);
    return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
  });
  expect(optionRing.style).toBe("solid");
  expect(optionRing.width).toBeGreaterThanOrEqual(2);
  await page.keyboard.press("Escape");
  await expect(selectContent).toBeHidden();
  await expect(order).toBeFocused();

  const search = page.getByRole("combobox", { name: "Buscar canciones" });
  await search.fill("zzzznoexiste");
  const loading = page.locator("[aria-busy=\"true\"]");
  await expect(loading).toBeVisible();
  const loadingRing = await focusWithKeyboard(page, search);
  expect(loadingRing.style).toBe("solid");
  expect(loadingRing.width).toBeGreaterThanOrEqual(2);
  const skeleton = loading.locator("> div").first();
  expect(await skeleton.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
  await expect(page.getByText("No encontramos canciones. Prueba con otro título o artista.")).toBeVisible();
  expect(await page.locator("#global-search-results").evaluate((el) => getComputedStyle(el.parentElement as HTMLElement).backgroundColor)).toBe("rgb(24, 24, 26)");
  await search.fill("");
});

test("applies cover accent to Apple controls and keeps window materials visible", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("stefani.theme", "apple"));
  await waitForApp(page);
  await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
  await openAppearance(page);
  const accentGroup = page.getByRole("group", { name: "Acento", exact: true });
  const play = page.locator("button.transport-play");
  const shellValues = () =>
    page.locator(".app-shell").evaluate((el) => {
      const style = getComputedStyle(el);
      return {
        primary: style.getPropertyValue("--apple-primary").trim(),
        accent: style.getPropertyValue("--apple-accent").trim(),
      };
    });
  expect(await shellValues()).toEqual({ primary: "#ffffff", accent: "#1ed760" });
  expect(await play.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(255, 255, 255)");

  await accentGroup.getByRole("button", { name: "De la portada", exact: true }).click();
  await expect(accentGroup.getByRole("button", { name: "De la portada", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).toHaveAttribute("data-stefani-accent", "theme");

  await page.evaluate(() => {
    const root = document.documentElement;
    root.style.setProperty("--color-accent", "#ee2f2f");
    root.style.setProperty("--color-on-accent", "#ffffff");
    root.dataset.stefaniAccent = "cover";
  });
  expect(await shellValues()).toEqual({ primary: "#ee2f2f", accent: "#ee2f2f" });
  const readCoverControls = () =>
    page.evaluate(() => {
      const playButton = document.querySelector("button.transport-play") as HTMLElement;
      const switchButton = document.querySelector("button[role=\"switch\"][aria-checked=\"true\"]") as HTMLElement;
      return {
        playBackground: getComputedStyle(playButton).backgroundColor,
        playColor: getComputedStyle(playButton).color,
        switchBackground: getComputedStyle(switchButton).backgroundColor,
      };
    });
  await expect.poll(async () => (await readCoverControls()).playBackground).toBe("rgb(238, 47, 47)");
  await expect.poll(async () => (await readCoverControls()).switchBackground).toBe("rgb(238, 47, 47)");
  const coverControls = await readCoverControls();
  expect(coverControls.playBackground).toBe("rgb(238, 47, 47)");
  expect(coverControls.playColor).toBe("rgb(255, 255, 255)");
  expect(coverControls.switchBackground).toBe("rgb(238, 47, 47)");

  await accentGroup.getByRole("button", { name: "Del tema", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-stefani-accent", "theme");
  expect(await shellValues()).toEqual({ primary: "#ffffff", accent: "#1ed760" });
  await expect.poll(async () => play.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(255, 255, 255)");
  expect(await play.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(255, 255, 255)");

  const effects = page.getByRole("group", { name: "Efecto de ventana", exact: true });
  const chrome = [".app-titlebar", ".app-sidebar", "#main-content", ".app-side-panel"];
  for (const [name, mode] of [["Mica", "mica"], ["Acrílico", "acrylic"], ["Transparente", "transparent"]] as const) {
    await effects.getByRole("button", { name, exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-window-effect", mode);
    const colors = await page.evaluate((selectors) => selectors.map((selector) =>
      getComputedStyle(document.querySelector(selector)!).backgroundColor), chrome);
    expect(colors).toEqual(chrome.map(() => "rgba(0, 0, 0, 0)"));
    const shellBackground = await page.locator(".app-shell").evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(shellBackground).not.toBe("rgb(15, 15, 16)");
    expect(await page.locator(".transport-layout").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(33, 33, 36)");
  }
  await effects.getByRole("button", { name: "Sólida", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-window-effect", "solid");
  expect(await page.locator(".app-sidebar").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(24, 24, 26)");
  expect(await page.locator(".app-shell").evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(15, 15, 16)");
});

test("verifies keyboard focus and non-colour active cues across Apple surfaces", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("stefani.theme", "apple"));
  await waitForApp(page);
  await expect(page.locator("html")).toHaveAttribute("data-stefani-theme", "apple");

  const search = page.getByRole("combobox", { name: "Buscar canciones" });
  const searchRing = await focusWithKeyboard(page, search);
  expect(searchRing.style).toBe("solid");
  expect(searchRing.width).toBeGreaterThanOrEqual(2);

  const activeNav = page.getByRole("button", { name: "Inicio", exact: true });
  await expect(activeNav).toHaveAttribute("aria-current", "page");
  expect(await activeNav.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe("rgb(44, 44, 48)");

  const idlePlay = page.locator("button.transport-play");
  await expect(idlePlay).toBeDisabled();
  await expect(idlePlay).toHaveAttribute("aria-label", "Reproducir");
  expect(parseFloat(await idlePlay.evaluate((el) => getComputedStyle(el).opacity))).toBeLessThan(1);

  await page.getByRole("button", { name: /Reproducir Paper Boats/ }).click();
  const activePlay = page.locator("button.transport-play");
  await expect(activePlay).toBeEnabled();
  const playRing = await focusWithKeyboard(page, activePlay);
  expect(playRing.style).toBe("solid");
  expect(playRing.width).toBeGreaterThanOrEqual(2);
  await expect(activePlay.locator("svg")).toBeVisible();
  expect(["Reproducir", "Pausar"]).toContain(await activePlay.getAttribute("aria-label"));

  const add = page.locator("footer.app-playerbar").getByRole("button", { name: "Agregar a una lista" });
  await add.click();
  const dialog = page.getByRole("dialog", { name: "Agregar a una lista" });
  await expect(dialog).toBeVisible();
  const listo = dialog.getByRole("button", { name: "Listo", exact: true });
  const dialogRing = await focusWithKeyboard(page, listo);
  expect(dialogRing.style).toBe("solid");
  expect(dialogRing.width).toBeGreaterThanOrEqual(2);
  await listo.click();
  await expect(dialog).toBeHidden();

  const library = page.getByRole("button", { name: "Biblioteca", exact: true });
  const libraryRing = await focusWithKeyboard(page, library);
  expect(libraryRing.style).toBe("solid");
  expect(libraryRing.width).toBeGreaterThanOrEqual(2);
});

test("keeps Apple tokens and portal styles out of the mobile shell", async ({ page }) => {
  await page.addInitScript(() => window.localStorage.setItem("stefani.theme", "apple"));
  await page.setViewportSize({ width: 432, height: 768 });
  await page.goto("/?mobile=1");
  await expect(page.locator(".mobile-shell")).toBeVisible();
  await expect(page.locator(".app-shell")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveAttribute("data-stefani-theme", "apple");
  const state = await page.evaluate(() => {
    const root = document.documentElement;
    const probe = document.createElement("div");
    probe.className = "stefani-select-content";
    probe.style.display = "none";
    document.body.appendChild(probe);
    const result = {
      theme: root.dataset.stefaniTheme,
      backgroundToken: getComputedStyle(root).getPropertyValue("--color-bg").trim(),
      portalBackground: getComputedStyle(probe).backgroundColor,
      shellBackground: getComputedStyle(document.querySelector(".mobile-shell") as HTMLElement).backgroundColor,
    };
    probe.remove();
    return result;
  });
  expect(state.theme).not.toBe("apple");
  expect(state.backgroundToken).not.toBe("#0f0f10");
  expect(state.portalBackground).not.toBe("rgb(33, 33, 36)");
  expect(state.shellBackground).not.toBe("rgb(15, 15, 16)");
  expect(await page.evaluate(() => window.localStorage.getItem("stefani.theme"))).toBe("apple");
});
