import { useEffect, useRef, useState } from "react";
import { Download, BookOpen, CheckCircle2, ChevronLeft, ChevronRight, Info, KeyRound, ListMusic, Palette, PlugZap, SlidersHorizontal, Sparkles, Trash2, UserRound } from "lucide-react";
import { useApp } from "../../stores/appStore";
import { useThemeStore } from "../../stores/themeStore";
import { useLyricPrefs } from "../../lib/lyricPrefs";
import { useLyricSourcePrefs } from "../../lib/lyricSourcePrefs";
import { LLM_PRESETS, presetByID } from "../../lib/llmPresets";
import {
  ACCENT_LABELS,
  ACCENT_MODES,
  THEME_LABELS,
} from "../../lib/theme";
import type { LLMSettings, Settings, SettingsInput, TestOutcome } from "../../lib/types";
import { ThemeGallery } from "../settings/ThemeGallery";
import { DownloadSettingsSection } from "../settings/DownloadSettingsSection";
import { LyricSettingsSection } from "../settings/LyricSettingsSection";
import { LyricSourcesSection } from "../settings/LyricSourcesSection";
import { AudioPanel } from "../settings/AudioPanel";
import { SelectMenu } from "../../components/ui/SelectMenu";
import { Switch } from "../../components/ui/Switch";
import { Button } from "../../components/ui/Button";

type SectionId =
  | "apariencia"
  | "audio"
  | "descargas"
  | "letras"
  | "fuentes-letras"
  | "cuenta"
  | "proveedor"
  | "acerca";

interface Row {
  id: SectionId;
  title: string;
  summary: string;
  icon: typeof Palette;
}

const SECTION_TITLES: Record<SectionId, string> = {
  apariencia: "Apariencia",
  audio: "Audio",
  descargas: "Descargas",
  letras: "Letras",
  "fuentes-letras": "Fuentes de letras",
  cuenta: "Cuenta",
  proveedor: "Proveedor de IA",
  acerca: "Acerca de",
};

function endpointOrigin(value: string) {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

const fieldClass =
  "m-settings-input";

/**
 * Android settings: a native-style hub of grouped rows that open a focused
 * detail screen. Every control writes its value as soon as it is touched; there
 * is no global "Guardar cambios" step. Theme, accent, pulse, lyrics, lyric
 * sources and audio preferences already persist on change; provider changes
 * are saved when a field loses focus or a preset/model is tapped.
 */
export function MobileSettingsView() {
  const settings = useApp((state) => state.settings);
  const info = useApp((state) => state.info);
  const account = useApp((state) => state.account);
  const saveSettings = useApp((state) => state.saveSettings);
  const testLLM = useApp((state) => state.testLLM);
  const clearKey = useApp((state) => state.clearKey);

  const themeId = useThemeStore((state) => state.themeId);
  const accentMode = useThemeStore((state) => state.accentMode);
  const lyricPrefs = useLyricPrefs();
  const { prefs: sourcePrefs, isEnabled } = useLyricSourcePrefs();

  const [section, setSection] = useState<SectionId | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
  }, [section]);

  const enabledSources = sourcePrefs.order.filter((id) => isEnabled(id)).length;
  const providerName = settings?.llm.provider
    ? presetByID(settings.llm.provider)?.name ?? "Personalizado"
    : settings?.llm.baseUrl
      ? "Personalizado"
      : "Sin configurar";
  const lyricSummary = lyricPrefs.translation
    ? "Traducción y pronunciación"
    : lyricPrefs.pronunciation
      ? "Pronunciación"
      : "Solo letra";

  const groups: Array<{ title: string; rows: Row[] }> = [
    {
      title: "Reproductor",
      rows: [
        {
          id: "apariencia",
          title: "Apariencia",
          summary: `${THEME_LABELS[themeId]} · ${ACCENT_LABELS[accentMode]}`,
          icon: Palette,
        },
        {
          id: "audio",
          title: "Audio",
          summary: "Ecualizador y audio espacial",
          icon: SlidersHorizontal,
        },
        {
          id: "descargas",
          title: "Descargas",
          summary: "Almacenamiento de la app",
          icon: Download,
        },
        {
          id: "letras",
          title: "Letras",
          summary: lyricSummary,
          icon: ListMusic,
        },
        {
          id: "fuentes-letras",
          title: "Fuentes de letras",
          summary: `${enabledSources} activas`,
          icon: BookOpen,
        },
      ],
    },
    {
      title: "Conexiones",
      rows: [
        {
          id: "cuenta",
          title: "Cuenta",
          summary: account?.connected ? account.name : account?.connecting ? "Conectando…" : "Opcional",
          icon: UserRound,
        },
        {
          id: "proveedor",
          title: "Proveedor de IA",
          summary: settings?.llm.model ? `${providerName} · ${settings.llm.model}` : providerName,
          icon: Sparkles,
        },
      ],
    },
    {
      title: "Aplicación",
      rows: [
        {
          id: "acerca",
          title: "Acerca de",
          summary: info?.version ? `Versión ${info.version}` : "STEFANI",
          icon: Info,
        },
      ],
    },
  ];

  const saveBackend = async (patch: Partial<SettingsInput>) => {
    const current = useApp.getState().settings;
    if (!current) return false;
    return saveSettings({
      llm: current.llm,
      features: { ...current.features, youtubeMusic: true },
      accent: current.accent,
      windowEffect: current.windowEffect,
      windowTransparency: current.windowTransparency,
      apiKey: "",
      ...patch,
    });
  };

  return (
    <div className="m-settings">
      <header className="m-settings-head">
        {section ? (
          <button
            type="button"
            className="m-icon-btn"
            onClick={() => setSection(null)}
            aria-label="Volver a ajustes"
          >
            <ChevronLeft size={24} aria-hidden="true" />
          </button>
        ) : null}
        <h1>{section ? SECTION_TITLES[section] : "Ajustes"}</h1>
      </header>

      <div className="m-settings-scroll" ref={scrollRef}>
        {!section ? (
          <div className="m-settings-hub">
            {groups.map((group) => (
              <section key={group.title} className="m-settings-group" aria-label={group.title}>
                <h2 className="m-settings-group-title">{group.title}</h2>
                <ul className="m-settings-list">
                  {group.rows.map(({ id, title, summary, icon: Icon }) => (
                    <li key={id}>
                      <button type="button" className="m-settings-row" onClick={() => setSection(id)}>
                        <span className="m-settings-row-icon" aria-hidden="true">
                          <Icon size={19} />
                        </span>
                        <span className="m-settings-row-text">
                          <span className="m-settings-row-label">{title}</span>
                          <span className="m-settings-row-summary">{summary}</span>
                        </span>
                        <ChevronRight size={18} className="m-settings-chevron" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : null}

        {section === "apariencia" ? <MobileAppearanceSection /> : null}
        {section === "audio" ? <MobileAudioSection /> : null}
        {section === "descargas" ? <DownloadSettingsSection /> : null}
        {section === "letras" && settings ? (
          <div className="m-settings-detail">
            <LyricSettingsSection />
            <div className="m-settings-block">
              <p className="m-settings-block-title">Inglés para la pronunciación</p>
              <SelectMenu
                label="Inglés para la pronunciación generada"
                value={settings.accent}
                onValueChange={(accent) => void saveBackend({ accent })}
                options={[
                  { value: "en-US", label: "Inglés estadounidense" },
                  { value: "en-GB", label: "Inglés británico" },
                ]}
                className="m-settings-select"
              />
            </div>
          </div>
        ) : null}
        {section === "fuentes-letras" ? (
          <div className="m-settings-detail">
            <LyricSourcesSection />
          </div>
        ) : null}
        {section === "cuenta" ? <MobileAccountSection /> : null}
        {section === "proveedor" && settings ? (
          <MobileProviderSection
            settings={settings}
            saveSettings={saveSettings}
            testLLM={testLLM}
            clearKey={clearKey}
          />
        ) : null}
        {section === "acerca" ? <MobileAboutSection /> : null}
      </div>
    </div>
  );
}

function MobileAppearanceSection() {
  const accentMode = useThemeStore((state) => state.accentMode);
  const setAccentMode = useThemeStore((state) => state.setAccentMode);
  const immersiveCoverPulse = useThemeStore((state) => state.immersiveCoverPulse);
  const setImmersiveCoverPulse = useThemeStore((state) => state.setImmersiveCoverPulse);

  return (
    <div className="m-settings-detail">
      <ThemeGallery variant="mobile" />
      <div className="m-settings-block">
        <p className="m-settings-block-title">Color de acento</p>
        <div className="m-settings-pills" role="group" aria-label="Acento">
          {ACCENT_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={accentMode === mode}
              onClick={() => setAccentMode(mode)}
            >
              {ACCENT_LABELS[mode]}
            </button>
          ))}
        </div>
      </div>
      <div className="m-settings-block">
        <Switch
          label="Latido de la portada"
          description="La portada del reproductor palpita con los golpes graves de la música."
          checked={immersiveCoverPulse}
          onChange={setImmersiveCoverPulse}
        />
      </div>
    </div>
  );
}

function MobileAudioSection() {
  return (
    <div className="m-settings-detail">
      <AudioPanel />
    </div>
  );
}

function MobileAccountSection() {
  const account = useApp((state) => state.account);
  const playlists = useApp((state) => state.accountPlaylists);
  const connectAccount = useApp((state) => state.connectAccount);
  const signOutAccount = useApp((state) => state.signOutAccount);
  const refreshAccount = useApp((state) => state.refreshAccount);
  const importAccountPlaylist = useApp((state) => state.importAccountPlaylist);

  const issueText = (() => {
    switch (account?.loginIssue) {
      case "blocked":
        return "Google no permite iniciar sesión dentro de la app en este dispositivo. Puedes seguir usando la búsqueda, tus listas y el audio local sin cuenta.";
      case "cancelled":
      case "closed":
      case "network":
      case "not_confirmed":
        return "No se completó el inicio de sesión. Puedes intentarlo de nuevo.";
      case "not_opened":
        return "No se pudo abrir el inicio de sesión de Google. Vuelve a intentar.";
      default:
        return "";
    }
  })();

  return (
    <div className="m-settings-detail">
      <section className="m-settings-block m-account-card">
        <div className="m-account-head">
          {account?.connected && account.avatar ? (
            <img src={account.avatar} alt="" className="m-account-avatar" />
          ) : (
            <span className="m-account-avatar m-account-avatar-empty" aria-hidden="true">
              <UserRound size={20} />
            </span>
          )}
          <div className="m-account-meta">
            <p className="m-settings-block-title">
              {account?.connected ? account.name : "Cuenta de Google"}
            </p>
            <p className="m-settings-info-copy">
              {account?.connected
                ? `${account.email || "Cuenta conectada"}${account.playlists > 0 ? ` · ${account.playlists} playlists` : ""}`
                : "Opcional. Conéctala para ver tus playlists, recomendaciones y «Escuchar de nuevo» de tu cuenta. La búsqueda, los artistas y el audio local funcionan sin cuenta."}
            </p>
          </div>
        </div>

        {issueText ? <p role="status" className="m-account-notice">{issueText}</p> : null}
        {account?.expired ? (
          <p role="status" className="m-account-notice">La sesión caducó. Vuelve a conectar tu cuenta.</p>
        ) : null}

        <div className="m-account-actions">
          {account?.connected ? (
            <Button size="md" variant="ghost" onClick={() => void signOutAccount()}>
              Cerrar sesión
            </Button>
          ) : account?.connecting ? (
            <Button size="md" variant="primary" disabled>
              Conectando…
            </Button>
          ) : (
            <Button size="md" variant="primary" onClick={() => void connectAccount()}>
              Conectar
            </Button>
          )}
          {account?.loginIssue === "not_confirmed" && !account?.connected ? (
            <Button size="md" variant="subtle" onClick={() => void refreshAccount()}>
              Comprobar de nuevo
            </Button>
          ) : null}
        </div>
      </section>

      {account?.connected ? (
        <section className="m-settings-block">
          <p className="m-settings-block-title">Playlists de tu cuenta</p>
          {playlists.length === 0 ? (
            <p className="m-settings-info-copy">No hay playlists para importar.</p>
          ) : (
            <ul className="m-account-playlists">
              {playlists.map((playlist) => (
                <li key={playlist.id} className="m-account-playlist">
                  <div className="m-account-playlist-text">
                    <span className="m-settings-row-label">{playlist.title}</span>
                    <span className="m-settings-row-summary">{playlist.subtitle}</span>
                  </div>
                  <Button
                    size="sm"
                    variant="subtle"
                    onClick={() => void importAccountPlaylist(playlist.id, playlist.title)}
                  >
                    Importar
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}

function MobileAboutSection() {
  const info = useApp((state) => state.info);
  return (
    <div className="m-settings-detail">
      <section className="m-settings-info">
        <Info size={20} aria-hidden="true" />
        <div>
          <p className="m-settings-info-title">STEFANI</p>
          <p className="m-settings-info-copy">
            {info?.tagline || "Reproductor de música con letras sincronizadas."}
          </p>
          <p className="m-settings-info-meta">Versión {info?.version ?? "0.1.0"} · Android</p>
        </div>
      </section>
    </div>
  );
}

function MobileProviderSection({
  settings,
  saveSettings,
  testLLM,
  clearKey,
}: {
  settings: Settings;
  saveSettings: ReturnType<typeof useApp.getState>["saveSettings"];
  testLLM: ReturnType<typeof useApp.getState>["testLLM"];
  clearKey: ReturnType<typeof useApp.getState>["clearKey"];
}) {
  const [llm, setLlm] = useState<LLMSettings>(settings.llm);
  const [apiKey, setApiKey] = useState("");
  const [models, setModels] = useState<string[]>([]);
  const [modelsNotice, setModelsNotice] = useState("");
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<TestOutcome | null>(null);
  const [error, setError] = useState("");
  const [savedNotice, setSavedNotice] = useState("");

  const activePreset =
    presetByID(llm.provider) ??
    LLM_PRESETS.find((preset) => preset.baseUrl.replace(/\/$/, "") === llm.baseUrl.replace(/\/$/, ""));
  const requiresProviderKey = Boolean(
    settings.hasKey && endpointOrigin(settings.llm.baseUrl) !== endpointOrigin(llm.baseUrl),
  );

  const persist = async (next: LLMSettings, key = ""): Promise<boolean> => {
    if (!next.baseUrl.trim() || !next.model.trim()) {
      setError("Completa la URL base y el modelo.");
      return false;
    }
    const current = useApp.getState().settings;
    if (!current) return false;
    if (requiresProviderKey && !key.trim()) {
      setError("Escribe la clave del nuevo proveedor.");
      return false;
    }
    setError("");
    const ok = await saveSettings({
      llm: next,
      features: { ...current.features, youtubeMusic: true },
      accent: current.accent,
      windowEffect: current.windowEffect,
      windowTransparency: current.windowTransparency,
      apiKey: key,
    });
    if (ok) {
      setSavedNotice("Guardado");
      if (key) setApiKey("");
    }
    return ok;
  };

  const applyPreset = (presetId: string) => {
    setModels([]);
    setModelsNotice("");
    setResult(null);
    const preset = presetByID(presetId);
    const next = preset
      ? { ...llm, provider: preset.id, baseUrl: preset.baseUrl, model: preset.model }
      : { ...llm, provider: "" };
    if (endpointOrigin(llm.baseUrl) !== endpointOrigin(next.baseUrl)) setApiKey("");
    setLlm(next);
    const needsKey = Boolean(settings.hasKey && endpointOrigin(settings.llm.baseUrl) !== endpointOrigin(next.baseUrl));
    if (!needsKey) void persist(next);
    else setSavedNotice("");
  };

  const changeField = (patch: Partial<LLMSettings>) => {
    setLlm((current) => ({ ...current, ...patch }));
    setSavedNotice("");
    setResult(null);
  };

  const blurSave = () => {
    if (requiresProviderKey && !apiKey.trim()) {
      setError("Escribe la clave del nuevo proveedor.");
      return;
    }
    void persist(llm, apiKey.trim());
  };

  const runTest = async () => {
    if (testing) return;
    setTesting(true);
    try {
      const ok = await persist(llm, apiKey.trim());
      if (!ok) return;
      const outcome = await testLLM();
      if (!outcome) return;
      setResult(outcome);
      if (outcome.ok) {
        setModels(outcome.models ?? []);
        setModelsNotice(outcome.modelsNotice ?? "");
      }
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="m-settings-detail">
      <section className="m-settings-block">
        <p className="m-settings-block-title">Proveedor</p>
        <div className="m-settings-pills" role="group" aria-label="Proveedor de IA">
          {LLM_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              aria-pressed={activePreset?.id === preset.id}
              onClick={() => applyPreset(preset.id)}
            >
              {preset.name}
            </button>
          ))}
          <button type="button" aria-pressed={!activePreset} onClick={() => applyPreset("")}>
            Personalizado
          </button>
        </div>
        {activePreset?.note ? <p className="m-settings-note">{activePreset.note}</p> : null}
      </section>

      <section className="m-settings-block">
        <label className="m-settings-field">
          <span>URL base</span>
          <input
            className={fieldClass}
            value={llm.baseUrl}
            onChange={(event) => changeField({ baseUrl: event.target.value })}
            onBlur={blurSave}
            placeholder="https://api.openai.com/v1"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
          />
        </label>
        <label className="m-settings-field">
          <span>Modelo</span>
          {models.length > 0 ? (
            <SelectMenu
              label="Modelo disponible en el proveedor"
              value={llm.model}
              options={Array.from(new Set([...(llm.model ? [llm.model] : []), ...models])).map((model) => ({
                value: model,
                label: model,
              }))}
              onValueChange={(model) => {
                changeField({ model });
                void persist({ ...llm, model }, apiKey.trim());
              }}
              className="m-settings-select"
            />
          ) : (
            <input
              className={fieldClass}
              aria-label="Modelo"
              value={llm.model}
              onChange={(event) => changeField({ model: event.target.value })}
              onBlur={blurSave}
              placeholder={activePreset?.model ?? "nombre-del-modelo"}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
            />
          )}
          {!models.length && activePreset?.models?.length ? (
            <SelectMenu
              label="Modelos sugeridos"
              value=""
              placeholder="Modelos sugeridos"
              options={activePreset.models.map((model) => ({ value: model, label: model }))}
              onValueChange={(model) => {
                changeField({ model });
                void persist({ ...llm, model }, apiKey.trim());
              }}
              className="m-settings-select"
            />
          ) : null}
          {models.length > 0 ? (
            <p className="m-settings-note">{models.length} modelos disponibles.</p>
          ) : modelsNotice ? (
            <p className="m-settings-note">{modelsNotice}</p>
          ) : null}
        </label>
        <label className="m-settings-field">
          <span>{requiresProviderKey ? "Clave del nuevo proveedor" : settings.hasKey ? "Clave guardada" : "Clave de API"}</span>
          <div className="m-settings-key">
            <KeyRound size={16} aria-hidden="true" />
            <input
              type="password"
              value={apiKey}
              autoComplete="off"
              onChange={(event) => setApiKey(event.target.value)}
              onBlur={blurSave}
              placeholder={settings.hasKey && !requiresProviderKey ? "••••••••••••" : "Pega tu clave"}
            />
          </div>
        </label>
        {error ? <p className="m-settings-error" role="alert">{error}</p> : null}
        {savedNotice ? <p className="m-settings-saved" role="status">{savedNotice}</p> : null}
        {settings.keyStoreError ? <p className="m-settings-error">{settings.keyStoreError}</p> : null}
      </section>

      <div className="m-settings-actions">
        <Button
          size="lg"
          variant="primary"
          icon={<PlugZap size={16} />}
          disabled={testing}
          onClick={() => void runTest()}
          className="m-settings-action"
        >
          {testing ? "Probando…" : "Probar conexión"}
        </Button>
        <Button
          size="lg"
          variant="danger"
          icon={<Trash2 size={16} />}
          disabled={!settings.hasKey || requiresProviderKey}
          onClick={() => void clearKey()}
          className="m-settings-action"
        >
          Eliminar clave
        </Button>
      </div>

      {result ? (
        <p role="status" className={result.ok ? "m-settings-result" : "m-settings-result m-settings-error"}>
          <CheckCircle2 size={17} aria-hidden="true" />
          {result.message}
          <span className="tnum">{result.latencyMs} ms</span>
        </p>
      ) : null}

      <details className="m-settings-advanced">
        <summary>Opciones avanzadas</summary>
        <div className="m-settings-advanced-body">
          <label className="m-settings-field">
            <span>Temperatura</span>
            <input
              className={fieldClass}
              type="number"
              inputMode="decimal"
              step="0.1"
              min={0}
              max={2}
              value={llm.temperature}
              onChange={(event) => changeField({ temperature: Number(event.target.value) })}
              onBlur={blurSave}
            />
          </label>
          <label className="m-settings-field">
            <span>Tiempo de espera (s)</span>
            <input
              className={fieldClass}
              type="number"
              inputMode="numeric"
              min={5}
              max={300}
              value={llm.timeoutSeconds}
              onChange={(event) => changeField({ timeoutSeconds: Number(event.target.value) })}
              onBlur={blurSave}
            />
          </label>
          <label className="m-settings-field">
            <span>Reintentos</span>
            <input
              className={fieldClass}
              type="number"
              inputMode="numeric"
              min={0}
              max={5}
              value={llm.maxRetries}
              onChange={(event) => changeField({ maxRetries: Number(event.target.value) })}
              onBlur={blurSave}
            />
          </label>
          <Switch
            checked={llm.jsonMode}
            onChange={(jsonMode) => {
              const next = { ...llm, jsonMode };
              changeField({ jsonMode });
              void persist(next, apiKey.trim());
            }}
            label="Pedir respuestas en formato JSON"
            description="Déjalo activado si tu proveedor admite este formato."
          />
        </div>
      </details>
    </div>
  );
}
