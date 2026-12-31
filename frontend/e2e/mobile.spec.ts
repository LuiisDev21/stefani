import { expect, test, type Page } from "@playwright/test";

/**
 * Mobile preview: the Android shell is selected with ?mobile=1 while the real
 * Go service supplies data. The viewport matches the TinyDroid phone screen.
 */
test.describe("STEFANI mobile shell", () => {
  test.use({ viewport: { width: 432, height: 768 } });

  async function openMobile(page: Page) {
    const errors: string[] = [];
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    await page.goto("/?mobile=1");
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Navegación principal" })).toBeVisible();
    // The desktop title bar and its hamburger must not appear. The mobile header
    // is just the screen title: no logo mark, no favourites heart, no divider.
    await expect(page.getByRole("button", { name: "Abrir navegación" })).toHaveCount(0);
    await expect(page.locator(".m-header button[aria-label='Favoritos']")).toHaveCount(0);
    await expect(page.locator(".m-header-mark")).toHaveCount(0);
    return errors;
  }

  test("tabs, search, list picker, full player and Android back route", async ({ page }) => {
    const errors = await openMobile(page);
    const tabs = page.getByRole("navigation", { name: "Navegación principal" });

    await tabs.getByRole("button", { name: "Biblioteca" }).click();
    await expect(page.getByRole("heading", { name: "Biblioteca", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /Guardadas/ })).toBeVisible();

    await tabs.getByRole("button", { name: "Buscar" }).click();
    const field = page.getByRole("searchbox", { name: "Buscar canciones" });
    await field.fill("paper");
    const results = page.getByRole("region", { name: "Resultados" });
    await expect(results).toBeVisible();
    const result = results.locator(".m-track").filter({ hasText: "Stefani Studio" }).locator(".m-track-main").first();
    await expect(result).toBeVisible();
    await result.click();

    const mini = page.getByRole("button", { name: /Abrir reproductor:/ });
    await expect(mini).toBeVisible();
    await mini.click();
    await expect(page.getByRole("dialog", { name: "Reproductor" })).toBeVisible();

    // Volume is gone; secondary actions are icon-only, and About uses Sparkles.
    await expect(page.getByRole("slider", { name: "Volumen" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Acerca de", exact: true })).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Acerca de esta canción" }).locator("svg.lucide-sparkles"),
    ).toHaveCount(1);

    // Add to list opens above the full player instead of hiding behind it.
    await page.getByRole("button", { name: "Agregar a una lista" }).click();
    const picker = page.getByRole("dialog", { name: "Agregar a una lista" });
    await expect(picker).toBeVisible();
    await expect(picker.getByRole("searchbox", { name: "Buscar listas" })).toBeVisible();
    await picker.getByRole("button", { name: "Listo" }).click();
    await expect(picker).toHaveCount(0);

    // Android Back closes the full player first.
    expect(await page.evaluate(() => (window as unknown as { __stefaniAndroidBack?: () => boolean }).__stefaniAndroidBack?.())).toBe(true);
    await expect(page.getByRole("dialog", { name: "Reproductor" })).toHaveCount(0);

    await mini.click();
    await page.getByRole("button", { name: "Letra", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Letra" })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __stefaniAndroidBack?: () => boolean }).__stefaniAndroidBack?.())).toBe(true);
    await expect(page.getByRole("dialog", { name: "Letra" })).toHaveCount(0);

    // Close the full player, leave search, then Back at Home lets Android exit.
    expect(await page.evaluate(() => (window as unknown as { __stefaniAndroidBack?: () => boolean }).__stefaniAndroidBack?.())).toBe(true);
    await expect(page.getByRole("dialog", { name: "Reproductor" })).toHaveCount(0);
    expect(await page.evaluate(() => (window as unknown as { __stefaniAndroidBack?: () => boolean }).__stefaniAndroidBack?.())).toBe(true);
    await expect(page.getByRole("heading", { name: "Biblioteca", exact: true })).toBeVisible();
    await tabs.getByRole("button", { name: "Inicio" }).click();
    await expect(page.getByRole("heading", { name: "Inicio", exact: true })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { __stefaniAndroidBack?: () => boolean }).__stefaniAndroidBack?.())).toBe(false);

    expect(errors).toEqual([]);
  });

  test("shows empty and offline search states and retries", async ({ page }) => {
    const errors = await openMobile(page);
    const tabs = page.getByRole("navigation", { name: "Navegación principal" });
    await tabs.getByRole("button", { name: "Buscar" }).click();
    const field = page.getByRole("searchbox", { name: "Buscar canciones" });

    await field.fill("zzzz sin coincidencias");
    await expect(page.getByText("Sin resultados para «zzzz sin coincidencias»")).toBeVisible();
    await expect(page.getByText("Revisa la ortografía o prueba con otro título o artista.")).toBeVisible();

    let offline = true;
    await page.route("**/wails/runtime*", async (route) => {
      const body = route.request().postData() ?? "";
      if (offline && body.includes("2296388846")) {
        await route.fulfill({ status: 503, contentType: "text/plain", body: "Sin conexión" });
      } else {
        await route.continue();
      }
    });

    await field.fill("paper");
    await expect(page.getByText("No se pudo buscar")).toBeVisible();
    await expect(page.getByText("Revisa la conexión e inténtalo de nuevo.")).toBeVisible();
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(page.getByText("No se pudo buscar")).toBeVisible();

    offline = false;
    await page.getByRole("button", { name: "Reintentar" }).click();
    await expect(page.getByRole("region", { name: "Resultados" })).toBeVisible();

    expect(errors.filter((text) => !/503|Failed to load resource/i.test(text))).toEqual([]);
  });

  test("keeps a long player title inside the viewport without a scrollbar", async ({ page }) => {
    const errors = await openMobile(page);
    const tabs = page.getByRole("navigation", { name: "Navegación principal" });
    await tabs.getByRole("button", { name: "Buscar" }).click();
    const field = page.getByRole("searchbox", { name: "Buscar canciones" });
    await field.fill("paper");
    const results = page.getByRole("region", { name: "Resultados" });
    await expect(results).toBeVisible();
    await results.locator(".m-track").filter({ hasText: "Stefani Studio" }).locator(".m-track-main").first().click();
    await page.getByRole("button", { name: /Abrir reproductor:/ }).click();
    await expect(page.getByRole("dialog", { name: "Reproductor" })).toBeVisible();

    await page.evaluate(() => {
      const title = document.querySelector(".m-now-title");
      if (title) title.textContent = "Una canción con un título extremadamente largo que no debería romper el layout del reproductor ni hacer aparecer un deslizador innecesario en la ventana de reproducción";
    });

    const metrics = await page.evaluate(() => {
      const body = document.querySelector(".m-now-body") as HTMLElement;
      return { scrollHeight: body.scrollHeight, clientHeight: body.clientHeight, scrollWidth: body.scrollWidth, clientWidth: body.clientWidth };
    });
    expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight);
    expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
    expect(errors).toEqual([]);
  });

  test("settings open as a hub of detail screens and save on touch", async ({ page }) => {
    const errors = await openMobile(page);
    const tabs = page.getByRole("navigation", { name: "Navegación principal" });

    await tabs.getByRole("button", { name: "Ajustes" }).click();
    await expect(page.getByRole("heading", { name: "Ajustes", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Reproductor", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Conexiones", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);

    await page.getByRole("button", { name: /^Apariencia/ }).click();
    await expect(page.getByRole("heading", { name: "Apariencia", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
    // Theme cards are full width and apply immediately.
    await expect(page.locator(".theme-gallery").first()).toHaveCSS("grid-template-columns", /\d+px/);
    await page.getByRole("button", { name: "Claro", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-stefani-theme", "papel");
    await page.getByRole("button", { name: "Oscuro", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-stefani-theme", "stefani");

    await page.getByRole("button", { name: "Volver a ajustes" }).click();
    await page.getByRole("button", { name: /^Letras/ }).click();
    await expect(page.getByRole("heading", { name: "Letras", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
    const pronunciation = page.getByRole("switch", { name: "Mostrar pronunciación" });
    const before = await pronunciation.getAttribute("aria-checked");
    await pronunciation.click();
    await expect(pronunciation).not.toHaveAttribute("aria-checked", before ?? "");
    await pronunciation.click();

    await page.getByRole("button", { name: "Volver a ajustes" }).click();
    await page.getByRole("button", { name: /^Fuentes de letras/ }).click();
    await expect(page.getByRole("heading", { name: "Fuentes de letras", exact: true })).toBeVisible();
    // Every lyric-source switch must keep its knob inside the 44x26 track.
    const strayKnobs = await page
      .locator('[data-testid="lyric-source"] > button[role="switch"]')
      .evaluateAll((switches) =>
        switches.flatMap((el) => {
          const knob = el.querySelector("span");
          if (!knob) return ["missing knob"];
          const track = el.getBoundingClientRect();
          const box = knob.getBoundingClientRect();
          return box.left >= track.left && box.right <= track.right && box.top >= track.top && box.bottom <= track.bottom
            ? []
            : [`${el.getAttribute("aria-label")} knob ${Math.round(box.left)}..${Math.round(box.right)} track ${Math.round(track.left)}..${Math.round(track.right)}`];
        }),
      );
    expect(strayKnobs).toEqual([]);
    const sourceToggle = page.getByRole("switch", { name: "Better Lyrics (sílaba)" });
    const sourceBefore = await sourceToggle.getAttribute("aria-checked");
    await sourceToggle.click();
    await expect(sourceToggle).not.toHaveAttribute("aria-checked", sourceBefore ?? "");
    await sourceToggle.click();
    await expect(sourceToggle).toHaveAttribute("aria-checked", sourceBefore ?? "false");

    await page.getByRole("button", { name: "Volver a ajustes" }).click();
    await page.getByRole("button", { name: /^Proveedor de IA/ }).click();
    await expect(page.getByRole("heading", { name: "Proveedor de IA", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Guardar cambios" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Probar conexión" })).toBeVisible();

    expect(errors).toEqual([]);
  });
});
