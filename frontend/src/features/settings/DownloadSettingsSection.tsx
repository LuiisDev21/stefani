import { useEffect } from "react";
import { FolderOpen, RotateCcw } from "lucide-react";
import { useDownloadStore } from "../../stores/downloadStore";
import { Button } from "../../components/ui/Button";
import { SectionTitle } from "../../components/ui/SectionTitle";

/** Settings section for the desktop downloads folder and Android storage. */
export function DownloadSettingsSection() {
  const settings = useDownloadStore((state) => state.settings);
  const error = useDownloadStore((state) => state.error);
  const loadSettings = useDownloadStore((state) => state.loadSettings);
  const pickFolder = useDownloadStore((state) => state.pickFolder);
  const saveSettings = useDownloadStore((state) => state.saveSettings);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  return (
    <section aria-label="Descargas" className="m-download-settings">
      <SectionTitle title="Descargas" />
      <p className="mt-2 max-w-[620px] text-[13px] leading-[1.55] text-muted">
        Las canciones descargadas se guardan para escucharlas sin conexión. Las descargas existentes permanecen en su
        ubicación actual; cambiar la carpeta solo afecta a las descargas nuevas.
      </p>

      <div className="mt-5 rounded-[10px] border border-line bg-card p-4">
        <p className="text-[12px] font-medium text-muted">Carpeta actual</p>
        <p className="mt-1 break-all text-[13.5px] text-ink">{settings?.folder || "Cargando…"}</p>
        {settings?.canChoose ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="subtle" icon={<FolderOpen size={14} />} onClick={() => void pickFolder()}>
              Elegir carpeta
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={<RotateCcw size={14} />}
              disabled={!settings.defaultFolder || settings.folder === settings.defaultFolder}
              onClick={() => void saveSettings("")}
            >
              Usar carpeta por defecto
            </Button>
          </div>
        ) : (
          <p className="mt-3 text-[12.5px] text-muted">
            En Android las descargas viven en el almacenamiento privado de la app; no se necesita permiso de almacenamiento externo.
          </p>
        )}
        {error ? <p className="mt-3 text-[12.5px] text-danger" role="alert">{error}</p> : null}
      </div>
    </section>
  );
}
