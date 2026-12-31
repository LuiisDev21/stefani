import { SelectMenu } from "../../components/ui/SelectMenu";
import { ThemeGallery } from "./ThemeGallery";
import { AudioPanel } from "./AudioPanel";
import { DownloadSettingsSection } from "./DownloadSettingsSection";
import { LyricSettingsSection } from "./LyricSettingsSection";
import { LyricSourcesSection } from "./LyricSourcesSection";
import { filterSections, SETTINGS_AREAS } from "./catalog";
import { BookOpen, CheckCircle2, Download, Info as InfoIcon, KeyRound, ListMusic, Palette, PlugZap, Search, SlidersHorizontal, Trash2, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { z } from "zod";
import { api, errorMessage } from "../../lib/api";
import { useApp } from "../../stores/appStore";
import { useThemeStore } from "../../stores/themeStore";
import {
  ACCENT_LABELS,
  ACCENT_MODES,
  WINDOW_EFFECTS,
  WINDOW_EFFECT_LABELS,
  WINDOW_EFFECT_DESCRIPTIONS,
  applyWindowEffect,
  normalizeWindowEffect,
  normalizeWindowTransparency,
  MAX_WINDOW_TRANSPARENCY,
} from "../../lib/theme";
import { plural } from "../../lib/format";
import type { Account, AppUpdate, Info, Settings, WindowEffect } from "../../lib/types";
import { Button } from "../../components/ui/Button";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { LogoMark } from "../../components/ui/Logo";
import { Switch } from "../../components/ui/Switch";
import { TopBar } from "../../components/layout/TopBar";
import { LLM_PRESETS, presetByID, type LLMPreset } from "../../lib/llmPresets";

const llmSchema = z.object({
  provider: z.string().optional().default(""),
  baseUrl: z
    .string()
    .trim()
    .min(1, "La URL base es obligatoria")
    .refine((value) => {
      try {
        const url = new URL(value);
        if (url.protocol === "https:") return true;
        const local = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
        return url.protocol === "http:" && local;
      } catch {
        return false;
      }
    }, "Usa una URL https, o http solo para localhost"),
  model: z.string().trim().min(1, "Indica el modelo"),
  temperature: z.number().min(0, "Minimo 0").max(2, "Maximo 2"),
  timeoutSeconds: z.number().int().min(5, "Minimo 5 s").max(300, "Maximo 300 s"),
  maxRetries: z.number().int().min(0, "Minimo 0").max(5, "Maximo 5"),
});

function endpointOrigin(value: string) {
  try { return new URL(value).origin; } catch { return null; }
}

const settingsIcons: Record<string, typeof Search> = {
  apariencia: Palette, musica: SlidersHorizontal, descargas: Download, letras: ListMusic, cuenta: UserRound,
  "fuentes-letras": BookOpen, proveedor: PlugZap, acerca: InfoIcon,
};

/** Everyday playback preferences first; account and service setup are separate. */
export function SettingsView() {
  const settings = useApp((state) => state.settings);
  const info = useApp((state) => state.info);
  const appUpdate = useApp((state) => state.appUpdate);
  const loadAppUpdate = useApp((state) => state.loadAppUpdate);
  const setUpdateDetailsOpen = useApp((state) => state.setUpdateDetailsOpen);
  const [checking, setChecking] = useState(false);
  const saveSettings = useApp((state) => state.saveSettings);
  const testLLM = useApp((state) => state.testLLM);
  const clearKey = useApp((state) => state.clearKey);
  const account = useApp((state) => state.account);
  const connectAccount = useApp((state) => state.connectAccount);
  const loadAccount = useApp((state) => state.loadAccount);
  const refreshAccount = useApp((state) => state.refreshAccount);
  const signOutAccount = useApp((state) => state.signOutAccount);

  const [form, setForm] = useState<Settings | null>(settings);
  const [apiKey, setApiKey] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  // Models discovered by the provider on /models. Empty until the connection is
  // tested, so the selector always reflects the API instead of a hardcoded list.
  const [models, setModels] = useState<string[]>([]);
  const [modelsNotice, setModelsNotice] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string; latencyMs: number } | null>(null);
  const [activeSection, setActiveSection] = useState("apariencia");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const baseline = useRef(settings);
  const searchRef = useRef<HTMLInputElement>(null);

  const sections = filterSections(query);
  // When the search filters out the active section, show the first match so
  // the right panel always reflects what the sidebar offers.
  const current = sections.some((section) => section.id === activeSection)
    ? activeSection
    : (sections[0]?.id ?? "");

  useEffect(() => {
    if (current === "acerca") void loadAppUpdate();
  }, [current, loadAppUpdate]);

  // YouTube Music is no longer a choice: the app always searches and plays
  // from it, so the form never carries a disabled flag that could be saved.
  useEffect(() => {
    const previous = baseline.current;
    baseline.current = settings;
    setForm((draft) => {
      if (!settings) return settings;
      const next = { ...settings, features: { ...settings.features, youtubeMusic: true } };
      if (!previous || !draft) return next;
      if (JSON.stringify(previous.llm) === JSON.stringify(settings.llm)) next.llm = draft.llm;
      if (previous.accent === settings.accent) next.accent = draft.accent;
      if (previous.windowEffect === settings.windowEffect) next.windowEffect = draft.windowEffect;
      if (previous.windowTransparency === settings.windowTransparency) next.windowTransparency = draft.windowTransparency;
      return next;
    });
  }, [settings]);

  useEffect(() => {
    if (current === "cuenta") void loadAccount();
  }, [current, loadAccount]);

  const preview = current === "apariencia" ? form : settings;
  const previewEffect = preview?.windowEffect;
  const previewTransparency = preview?.windowTransparency;
  useEffect(() => { applyWindowEffect(previewEffect, previewTransparency); }, [previewEffect, previewTransparency]);
  useEffect(() => () => { applyWindowEffect(baseline.current?.windowEffect, baseline.current?.windowTransparency); }, []);

  if (!form) {
    return (
      <div className="px-7 py-6">
        <p className="text-[12.5px] text-muted">Cargando ajustes…</p>
      </div>
    );
  }

  const update = (patch: Partial<Settings["llm"]>) => {
    if (patch.baseUrl !== undefined && endpointOrigin(form.llm.baseUrl) !== endpointOrigin(patch.baseUrl)) {
      setApiKey("");
      setErrors([]);
    }
    setForm({ ...form, llm: { ...form.llm, ...patch } });
  };

  const applyPreset = (preset: LLMPreset | undefined) => {
    // The models belong to the previous endpoint: drop them with the change.
    setModels([]);
    setModelsNotice("");
    setTestResult(null);
    if (!preset) {
      update({ provider: "" });
      return;
    }
    // A preset fills a working endpoint and model; both stay editable.
    update({ provider: preset.id, baseUrl: preset.baseUrl, model: preset.model });
  };

  const activePreset =
    presetByID(form.llm.provider) ??
    LLM_PRESETS.find((preset) => preset.baseUrl.replace(/\/$/, "") === form.llm.baseUrl.replace(/\/$/, ""));

  const requiresProviderKey = Boolean(settings?.hasKey &&
    endpointOrigin(settings.llm.baseUrl) !== endpointOrigin(form.llm.baseUrl));

  const persist = async () => {
    const parsed = llmSchema.safeParse(form.llm);
    if (!parsed.success) {
      setErrors(parsed.error.issues.map((issue) => issue.message));
      return false;
    }
    if (requiresProviderKey && !apiKey.trim()) {
      setErrors(["Escribe la clave del nuevo proveedor. No se reutilizará la clave guardada."]);
      return false;
    }
    setErrors([]);
    const ok = await saveSettings({
      llm: { ...form.llm, ...parsed.data },
      features: form.features,
      accent: settings?.accent ?? form.accent,
      windowEffect: normalizeWindowEffect(settings?.windowEffect ?? form.windowEffect),
      apiKey,
    });
    if (ok) setApiKey("");
    return ok;
  };

  const saveSection = async (section: string) => {
    if (saving) return;
    setSaving(true);
    try {
      if (section === "proveedor") {
        await persist();
      } else if (settings) {
        await saveSettings({
          llm: settings.llm,
          features: { ...settings.features, youtubeMusic: true },
          accent: section === "letras" ? form.accent : settings.accent,
          windowEffect: normalizeWindowEffect(section === "apariencia" ? form.windowEffect : settings.windowEffect),
          windowTransparency: section === "apariencia" ? normalizeWindowTransparency(form.windowTransparency) : undefined,
          apiKey: "",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const runTest = async () => {
    setTesting(true);
    try {
      // The backend tests what is saved, so an edited endpoint is saved first:
      // "probar" must test what the screen shows, not the previous value.
      const saved = await persist();
      if (!saved) return;
      const outcome = await testLLM();
      if (!outcome) return;
      setTestResult({ ok: outcome.ok, message: outcome.message, latencyMs: outcome.latencyMs });
      if (outcome.ok) {
        setModels(outcome.models ?? []);
        setModelsNotice(outcome.modelsNotice ?? "");
      }
    } finally {
      setTesting(false);
    }
  };

  const checkAppUpdate = async () => {
    setChecking(true);
    await loadAppUpdate();
    setChecking(false);
  };

  // Settings imported from a file bypass the store, so the screen reads the
  // saved values back from the backend.
  const reloadSettings = async () => {
    const current = await api.settings();
    baseline.current = current;
    useApp.setState({ settings: current });
    setForm(current);
    applyWindowEffect(current.windowEffect, current.windowTransparency);
  };

  const canSave = ["proveedor", "apariencia", "letras"].includes(current);
  const dirty = current === "proveedor"
    ? Boolean(apiKey.trim()) || JSON.stringify(form.llm) !== JSON.stringify(settings?.llm)
    : current === "letras" ? form.accent !== settings?.accent
    : normalizeWindowEffect(form.windowEffect) !== normalizeWindowEffect(settings?.windowEffect) ||
      normalizeWindowTransparency(form.windowTransparency) !== normalizeWindowTransparency(settings?.windowTransparency);

  const clearSearch = () => { setQuery(""); searchRef.current?.focus(); };

  return (
    <div className="min-h-0">
      <TopBar title="Ajustes" />
      <div className="stage-content settings-width max-w-[1090px] pb-20">
        <div className="settings-layout">
          <aside className="settings-index">
            <label className="relative block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input ref={searchRef} type="search" aria-label="Buscar ajustes" placeholder="Buscar ajustes"
                value={query} onChange={(event) => setQuery(event.target.value)} spellCheck={false}
                onKeyDown={(event) => { if (event.key === "Escape" && query) { event.stopPropagation(); clearSearch(); } }}
                className={`${inputClass} pl-9`} />
            </label>
            <nav aria-label="Secciones de ajustes" className="settings-nav mt-4">
              {SETTINGS_AREAS.map((area) => {
                const matches = sections.filter((section) => section.area === area.id);
                if (!matches.length) return null;
                return (
                  <div key={area.id} className="settings-nav-group">
                    <p className="settings-nav-label">{area.title}</p>
                    <div className="settings-nav-items flex flex-wrap gap-1">
                      {matches.map((section) => {
                        const Icon = settingsIcons[section.id];
                        return (
                          <button key={section.id} type="button" aria-current={section.id === current ? "page" : undefined}
                            onClick={() => setActiveSection(section.id)} className="settings-nav-button">
                            <Icon aria-hidden="true" size={15} strokeWidth={1.8} />{section.title}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </nav>
          </aside>

          <div className="settings-section min-w-0">
            {current === "cuenta" ? (
              <AccountSection
                account={account}
                supported={info?.platform !== "android"}
                onConnect={() => void connectAccount()}
                onSignOut={() => void signOutAccount()}
                onRefresh={() => void refreshAccount()}
              />
            ) : null}

            {current === "proveedor" ? (
              <ProviderSection
                form={form}
                apiKey={apiKey}
                requiresProviderKey={requiresProviderKey}
                errors={errors}
                models={models}
                modelsNotice={modelsNotice}
                testing={testing}
                testResult={testResult}
                activePreset={activePreset}
                onUpdate={update}
                onApplyPreset={applyPreset}
                onApiKeyChange={setApiKey}
                onTest={() => void runTest()}
                onClearKey={() => void clearKey()}
              />
            ) : null}

            {current === "musica" ? <MusicSection /> : null}
            {current === "descargas" ? <DownloadSettingsSection /> : null}

            {current === "letras" ? (
              <>
                <LyricSettingsSection />
                <div className="mt-5 max-w-sm border-t border-line-soft pt-4">
                  <Field label="Inglés para la pronunciación generada">
                    <SelectMenu label="Inglés para la pronunciación generada" value={form.accent}
                      onValueChange={(accent) => setForm({ ...form, accent })}
                      options={[{ value: "en-US", label: "Inglés estadounidense" }, { value: "en-GB", label: "Inglés británico" }]}
                      className="h-9 w-full" />
                  </Field>
                </div>
              </>
            ) : null}
            {current === "fuentes-letras" ? <LyricSourcesSection /> : null}
            {current === "apariencia" ? (
              <AppearanceSection
                android={info?.platform === "android"}
                windowEffect={normalizeWindowEffect(form.windowEffect)}
                windowTransparency={normalizeWindowTransparency(form.windowTransparency)}
                onWindowEffectChange={(value) => setForm({ ...form, windowEffect: value })}
                onWindowTransparencyChange={(value) => setForm({ ...form, windowTransparency: normalizeWindowTransparency(value) })}
              />
            ) : null}

            {current === "acerca" ? (
              <AboutSection
                info={info}
                appUpdate={appUpdate}
                checking={checking}
                onCheck={() => void checkAppUpdate()}
                onDetails={() => setUpdateDetailsOpen(true)}
                onReloadSettings={reloadSettings}
              />
            ) : null}

            {canSave ? (
              <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line-soft pt-4">
                <Button size="sm" variant="primary" disabled={!dirty || saving || testing}
                  onClick={() => void saveSection(current)}>
                  {saving ? "Guardando…" : "Guardar cambios"}
                </Button>
                <span className="text-[12px] text-muted">{dirty ? "Cambios sin guardar" : "Sin cambios pendientes"}</span>
              </div>
            ) : null}
            {!current ? (
              <div className="py-5">
                <p className="text-[14px] font-semibold text-ink">No hay resultados para «{query.trim()}»</p>
                <p className="mt-1 text-[12px] text-muted">Prueba con «brillo», «audio» o «actualización».</p>
                <Button className="mt-3" size="sm" variant="subtle" icon={<X size={14} />} onClick={clearSearch}>Limpiar búsqueda</Button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function AccountSection({
  account,
  supported,
  onConnect,
  onSignOut,
  onRefresh,
}: {
  account: Account | null;
  supported: boolean;
  onConnect: () => void;
  onSignOut: () => void;
  onRefresh: () => void;
}) {
  const issue = account?.loginIssue === "not_opened"
    ? "No se pudo abrir la ventana de Google. Vuelve a intentar."
    : account?.loginIssue === "closed_with_error"
      ? "La ventana de Google se cerró con un error. Vuelve a intentar."
      : account?.loginIssue === "not_confirmed"
        ? "No se confirmó la sesión. Si ya iniciaste sesión, puedes comprobar de nuevo."
        : null;
  if (!supported) {
    return (
      <section>
        <SectionTitle title="Cuenta" />
        <div className="mt-4 flex items-center gap-3 rounded-[10px] border border-line bg-elevated px-4 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-card text-muted">
            <UserRound className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] text-ink">YouTube Music</p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
              La cuenta de Google todavía no está disponible en Android. La búsqueda, la reproducción y tus listas locales sí funcionan.
            </p>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section>
      <SectionTitle title="Cuenta" />
      <div className="mt-4 flex items-center gap-3 rounded-[10px] border border-line bg-elevated px-4 py-3">
        {account?.connected && account.avatar ? (
          <img
            src={account.avatar}
            alt=""
            className="h-9 w-9 shrink-0 rounded-full border border-line object-cover"
          />
        ) : account?.connected ? (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-card text-[13px] text-muted">
            {account.name.slice(0, 1)}
          </span>
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-card text-muted">
            <UserRound className="h-4 w-4" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] text-ink">{account?.connected ? account.name : "YouTube Music"}</p>
          <p className="truncate text-[11.5px] text-muted">
            {account?.connected
              ? account.playlists > 0
                ? plural(account.playlists, "playlist", "playlists")
                : "Sin playlists"
              : account?.connecting
                ? "Termina el inicio de sesión en la ventana"
                : account?.locked
                  ? "Termina de cerrar sesión en la ventana"
                  : "Sin conectar"}
          </p>
          {issue && !account?.locked && !account?.connected && !account?.expired && (
            <p role="status" className="mt-1 text-[11.5px] text-muted">{issue}</p>
          )}
          {account?.expired ? (
            <p className="mt-1 text-[11.5px] text-faint">La sesión caducó. Vuelve a conectar tu cuenta.</p>
          ) : null}
        </div>
        {!account?.connected && !account?.locked && account?.loginIssue === "not_confirmed" && (
          <Button size="sm" variant="subtle" onClick={onRefresh}>Comprobar de nuevo</Button>
        )}
        {account?.connected ? (
          <Button size="sm" variant="ghost" onClick={onSignOut}>
            Cerrar sesión
          </Button>
        ) : account?.connecting ? (
          <Button size="sm" variant="primary" disabled>
            Inicié, estoy conectando
          </Button>
        ) : account?.locked ? (
          <Button size="sm" variant="primary" disabled>
            Cerrando sesión…
          </Button>
        ) : (
          <Button size="sm" variant="primary" onClick={onConnect}>
            Conectar
          </Button>
        )}
      </div>
    </section>
  );
}

function ProviderSection({
  form,
  apiKey,
  requiresProviderKey,
  errors,
  models,
  modelsNotice,
  testing,
  testResult,
  activePreset,
  onUpdate,
  onApplyPreset,
  onApiKeyChange,
  onTest,
  onClearKey,
}: {
  form: Settings;
  apiKey: string;
  requiresProviderKey: boolean;
  errors: string[];
  models: string[];
  modelsNotice: string;
  testing: boolean;
  testResult: { ok: boolean; message: string; latencyMs: number } | null;
  activePreset: LLMPreset | undefined;
  onUpdate: (patch: Partial<Settings["llm"]>) => void;
  onApplyPreset: (preset: LLMPreset | undefined) => void;
  onApiKeyChange: (value: string) => void;
  onTest: () => void;
  onClearKey: () => void;
}) {
  return (
    <section>
      <SectionTitle title="Proveedor de IA" />
      <div className="mt-4">
        <p className="text-[12px] font-semibold text-ink">Proveedor</p>
        <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Presets de proveedor de IA">
          {LLM_PRESETS.map((preset) => {
            const active = activePreset?.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => onApplyPreset(preset)}
                className={
                  active
                    ? "provider-option rounded-full border border-accent bg-accent/6 px-3.5 py-1.5 text-[13px] text-accent"
                    : "provider-option rounded-full border border-line px-3.5 py-1.5 text-[13px] text-muted transition-colors hover:bg-elevated hover:text-ink"
                }
              >
                <span
                  aria-hidden="true"
                  className="provider-mark"
                  style={{ "--provider-logo": `url("/provider-icons/${preset.icon}.svg")` } as CSSProperties}
                />
                {preset.name}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={!activePreset}
            onClick={() => onApplyPreset(undefined)}
            className={
              !activePreset
                ? "provider-option rounded-full border border-accent bg-accent/6 px-3.5 py-1.5 text-[13px] text-accent"
                : "provider-option rounded-full border border-line px-3.5 py-1.5 text-[13px] text-muted transition-colors hover:bg-elevated hover:text-ink"
            }
          >
            <SlidersHorizontal aria-hidden="true" size={14} />
            Personalizado
          </button>
        </div>
        {activePreset?.id === "cerebras" && <p className="mt-2 text-[12px] text-muted">{activePreset.note}</p>}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="URL base">
          <input
            value={form.llm.baseUrl}
            onChange={(event) => onUpdate({ baseUrl: event.target.value })}
            placeholder="https://api.openai.com/v1"
            className={inputClass}
            spellCheck={false}
          />
        </Field>
        <Field label="Modelo">
          {models.length > 0 ? (
            <SelectMenu value={form.llm.model} onValueChange={(model) => onUpdate({ model })}
              label="Modelo disponible en el proveedor" placeholder="Elegir modelo…"
              options={Array.from(new Set([...(form.llm.model ? [form.llm.model] : []), ...models]))
                .map((model) => ({ value: model, label: model }))}
              className="h-9 w-full" />
          ) : (
            <input
              aria-label="Modelo"
              value={form.llm.model}
              onChange={(event) => onUpdate({ model: event.target.value })}
              placeholder={activePreset?.model ?? "nombre-del-modelo"}
              className={inputClass}
              spellCheck={false}
            />
          )}
          {!models.length && !!activePreset?.models?.length && (
            <SelectMenu label="Modelos sugeridos" value="" placeholder="Modelos sugeridos"
              options={Array.from(new Set(activePreset.models)).map((model) => ({ value: model, label: model }))}
              onValueChange={(model) => onUpdate({ model })} className="mt-1 h-8 max-w-full" />
          )}
          {models.length > 0 ? (
            <p className="mt-1 text-[11px] text-faint">{models.length} modelos descubiertos. Elige uno y pulsa Guardar cambios.</p>
          ) : modelsNotice ? (
            <p className="mt-1 text-[11px] text-faint">{modelsNotice}</p>
          ) : (
            <p className="mt-1 text-[11px] text-faint">
              Prueba la conexión para ver los modelos disponibles.
            </p>
          )}
        </Field>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label={requiresProviderKey ? "Clave del nuevo proveedor" : form.hasKey ? "Clave guardada (escribe otra para reemplazarla)" : "Clave de API"}>
          <div className="relative">
            <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
            <input
              type="password"
              value={apiKey}
              autoComplete="off"
              onChange={(event) => onApiKeyChange(event.target.value)}
              placeholder={form.hasKey && !requiresProviderKey ? "••••••••••••" : "Pega tu clave"}
              className={`${inputClass} pl-9`}
            />
          </div>
        </Field>
      </div>

      <details className="settings-advanced">
        <summary>Opciones avanzadas</summary>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label="Temperatura">
            <input
              type="number"
              step="0.1"
              min={0}
              max={2}
              value={form.llm.temperature}
              onChange={(event) => onUpdate({ temperature: Number(event.target.value) })}
              className={inputClass}
            />
          </Field>
          <Field label="Tiempo de espera (segundos)">
            <input
              type="number"
              min={5}
              max={300}
              value={form.llm.timeoutSeconds}
              onChange={(event) => onUpdate({ timeoutSeconds: Number(event.target.value) })}
              className={inputClass}
            />
          </Field>
          <Field label="Reintentos">
            <input
              type="number"
              min={0}
              max={5}
              value={form.llm.maxRetries}
              onChange={(event) => onUpdate({ maxRetries: Number(event.target.value) })}
              className={inputClass}
            />
          </Field>
          <div className="sm:col-span-2">
          <Switch
            checked={form.llm.jsonMode}
            onChange={(value) => onUpdate({ jsonMode: value })}
            label="Pedir respuestas en formato JSON"
            description="Déjalo activado si tu proveedor admite este formato."
          />
          </div>
        </div>
      </details>

      {errors.length > 0 ? (
        <ul className="mt-3 space-y-1" role="alert">
          {errors.map((message) => (
            <li key={message} className="text-[12px] text-danger">
              {message}
            </li>
          ))}
        </ul>
      ) : null}

      {form.keyStoreError ? (
        <p className="mt-3 rounded-[7px] border border-danger/30 bg-danger/5 px-3 py-2 text-[11.5px] text-danger">
          {form.keyStoreError}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="subtle"
          icon={<PlugZap className="h-3.5 w-3.5" />}
          disabled={testing}
          onClick={onTest}
        >
          {testing ? "Probando…" : "Guardar y probar conexión"}
        </Button>
        <Button
          size="sm"
          variant="danger"
          icon={<Trash2 className="h-3.5 w-3.5" />}
          disabled={!form.hasKey || requiresProviderKey}
          onClick={onClearKey}
        >
          Eliminar clave
        </Button>
        <span className="text-[11px] text-faint">
          {requiresProviderKey ? "Se necesita una clave para este proveedor" : form.hasKey ? "Hay una clave guardada en el sistema" : "Sin clave guardada"}
        </span>
      </div>
      {testResult ? (
        <p
          role="status"
          className={
            testResult.ok
              ? "mt-2 flex items-center gap-2 text-[13px] text-ink"
              : "mt-2 flex items-center gap-2 text-[13px] text-danger"
          }
        >
          <CheckCircle2 className={testResult.ok ? "h-4 w-4 text-accent" : "h-4 w-4"} aria-hidden="true" />
          {testResult.message}
          <span className="text-[12px] text-faint tnum">{testResult.latencyMs} ms</span>
        </p>
      ) : null}
    </section>
  );
}

function MusicSection() {
  return <AudioPanel />;
}

function AppearanceSection({
  android,
  windowEffect,
  windowTransparency,
  onWindowEffectChange,
  onWindowTransparencyChange,
}: {
  android: boolean;
  windowEffect: WindowEffect;
  windowTransparency: number;
  onWindowEffectChange: (value: WindowEffect) => void;
  onWindowTransparencyChange: (value: number) => void;
}) {
  const immersiveCoverPulse = useThemeStore((state) => state.immersiveCoverPulse);
  const setImmersiveCoverPulse = useThemeStore((state) => state.setImmersiveCoverPulse);
  const accentMode = useThemeStore((state) => state.accentMode);
  const setAccentMode = useThemeStore((state) => state.setAccentMode);
  const pillClass = (active: boolean) =>
    active
      ? "rounded-full border border-accent bg-accent/6 px-3 py-1.5 text-[12.5px] text-accent"
      : "rounded-full border border-line px-3 py-1.5 text-[12.5px] text-muted transition-colors hover:bg-elevated hover:text-ink";

  return (
    <section>
      <SectionTitle title="Apariencia" />

      <div className="space-y-5">
        <ThemeGallery />

        <div>
          <p className="text-[12px] font-semibold text-ink">Color de acento</p>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Acento">
            {ACCENT_MODES.map((mode) => {
              const active = accentMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setAccentMode(mode)}
                  className={pillClass(active)}
                >
                  {ACCENT_LABELS[mode]}
                </button>
              );
            })}
          </div>
        </div>

        <Switch
          label="Latido de la portada"
          description="La portada del modo inmersivo palpita con los golpes graves de la música."
          checked={immersiveCoverPulse}
          onChange={setImmersiveCoverPulse}
        />

        {!android ? (
        <div>
          <p className="text-[12px] font-semibold text-ink">Efecto de ventana</p>
          <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Efecto de ventana">
            {WINDOW_EFFECTS.map((effect) => {
              const active = windowEffect === effect;
              return (
                <button
                  key={effect}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onWindowEffectChange(effect)}
                  className={pillClass(active)}
                >
                  {WINDOW_EFFECT_LABELS[effect]}
                </button>
              );
            })}
          </div>
          {windowEffect === "transparent" && (
            <div className="mt-3 max-w-[330px]">
              <div className="flex items-center justify-between gap-3 text-[12.5px] text-body">
                <span>Transparencia</span>
                <span className="font-semibold text-ink tnum" aria-hidden="true">{windowTransparency}%</span>
              </div>
              <input
                type="range"
                aria-label="Transparencia"
                aria-valuetext={windowTransparency + " por ciento"}
                min={0}
                max={MAX_WINDOW_TRANSPARENCY}
                step={1}
                value={windowTransparency}
                onChange={(event) => onWindowTransparencyChange(event.currentTarget.valueAsNumber)}
                className="mt-1 h-6 w-full cursor-pointer accent-accent"
              />
              <div aria-hidden="true" className="flex justify-between text-[11px] text-muted">
                <span>0% · Opaco</span><span>{MAX_WINDOW_TRANSPARENCY}% · Más transparente</span>
              </div>
            </div>
          )}
          <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
            {WINDOW_EFFECT_DESCRIPTIONS[windowEffect]} El tinte se previsualiza aquí; guarda para aplicar al reiniciar el efecto nativo.
          </p>
        </div>
        ) : null}
      </div>
    </section>
  );
}

function AboutSection({
  info,
  appUpdate,
  checking,
  onCheck,
  onDetails,
  onReloadSettings,
}: {
  info: Info | null;
  appUpdate: AppUpdate | null;
  checking: boolean;
  onCheck: () => void;
  onDetails: () => void;
  onReloadSettings: () => Promise<void>;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [portableBusy, setPortableBusy] = useState(false);
  const [portableNotice, setPortableNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(
    null,
  );

  const handleExport = async () => {
    setPortableBusy(true);
    setPortableNotice(null);
    try {
      const raw = await api.exportSettings();
      const blob = new Blob([raw], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "stefani-ajustes.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setPortableNotice({ kind: "ok", text: "Ajustes exportados." });
    } catch (error) {
      setPortableNotice({ kind: "error", text: errorMessage(error) });
    } finally {
      setPortableBusy(false);
    }
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPortableBusy(true);
    setPortableNotice(null);
    try {
      const raw = await file.text();
      await api.importSettings(raw);
      await onReloadSettings();
      setPortableNotice({ kind: "ok", text: "Ajustes importados." });
    } catch (error) {
      setPortableNotice({ kind: "error", text: errorMessage(error) });
    } finally {
      setPortableBusy(false);
    }
  };

  return (
    <section>
      <SectionTitle title="Acerca de" />
      <div className="mb-4 flex items-center gap-3">
        <LogoMark size={34} className="text-ink" />
        <div>
          <p className="font-display text-[15px] font-semibold tracking-[-0.02em] text-ink">STEFANI</p>
          <p className="text-[11.5px] text-muted">Versión instalada: {info?.version ?? appUpdate?.current ?? "—"}</p>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-between gap-4 rounded-[10px] border border-line bg-elevated px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-[13px] text-ink">
            {appUpdate?.storeManaged
              ? appUpdate.detail
              : appUpdate?.available
                ? `Versión ${appUpdate.latest} disponible`
                : (appUpdate?.detail ?? "Comprobando la última versión")}
          </p>
          <p className="truncate text-[11.5px] text-muted">
            {appUpdate?.available ? "Consulta los cambios antes de actualizar." : "Comprueba si hay una versión nueva."}
          </p>
        </div>
        {!appUpdate?.storeManaged && (
          <div className="flex shrink-0 flex-wrap justify-end gap-1">
            {appUpdate?.latest && <Button size="sm" variant="ghost" onClick={onDetails}>Ver novedades</Button>}
            <Button size="sm" variant="subtle" disabled={checking} onClick={onCheck}>
              {checking ? "Comprobando" : "Comprobar"}
            </Button>
          </div>
        )}
      </div>

      <div className="mt-4 rounded-[10px] border border-line bg-elevated px-4 py-3">
        <p className="text-[12px] font-semibold text-ink">Ajustes portátiles</p>
        <p className="mt-1 text-[11.5px] text-muted">
          Exporta tus preferencias a un archivo para llevarlas a otro equipo. La clave de API nunca se
          incluye y la del equipo de destino se conserva.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={portableBusy} onClick={() => void handleExport()}>
            Exportar ajustes
          </Button>
          <Button
            size="sm"
            variant="subtle"
            disabled={portableBusy}
            onClick={() => fileInput.current?.click()}
          >
            Importar ajustes
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            aria-label="Archivo de ajustes"
            onChange={(event) => void handleImportFile(event)}
          />
        </div>
        {portableNotice ? (
          <p
            role="status"
            className={
              portableNotice.kind === "ok"
                ? "mt-2 text-[11.5px] text-ink"
                : "mt-2 text-[11.5px] text-danger"
            }
          >
            {portableNotice.text}
          </p>
        ) : null}
      </div>
    </section>
  );
}

const inputClass =
  "h-9 w-full rounded-[7px] border border-line bg-bg px-3 text-[12.5px] text-ink placeholder:text-faint focus:border-accent/60";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] text-faint">{label}</span>
      {children}
    </label>
  );
}
