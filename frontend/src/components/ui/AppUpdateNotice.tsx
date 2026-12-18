import { Download, ExternalLink } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { api } from "../../lib/api";
import { useApp } from "../../stores/appStore";
import { Button } from "./Button";
import { Modal } from "./Modal";

const seenKey = "stefani.last-announced-release";
const seenThisSession = new Set<string>();

function firstAnnouncement(tag: string): boolean {
  if (!tag || seenThisSession.has(tag)) return false;
  seenThisSession.add(tag);
  try {
    if (localStorage.getItem(seenKey) === tag) return false;
    localStorage.setItem(seenKey, tag);
  } catch { /* An isolated or private WebView can still dismiss it for this session. */ }
  return true;
}

function cleanMarkdown(value: string) {
  // No remote HTML, clickable Markdown links, pictures or embedded media.
  return value.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*|\x60/g, "");
}

function Changelog({ notes }: { notes: string }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (!bullets.length) return;
    blocks.push(<ul className="list-disc space-y-1 pl-5" key={blocks.length}>
      {bullets.map((line, i) => <li key={i}>{line}</li>)}
    </ul>);
    bullets = [];
  };
  for (const raw of notes.split(/\r?\n/)) {
    const line = raw.trim();
    const bullet = line.match(/^(?:[-*+] |\d+\. )(.+)$/);
    if (bullet) {
      bullets.push(cleanMarkdown(bullet[1]));
      continue;
    }
    flush();
    const heading = line.match(/^#{1,6}\s+(.+)$/);
    if (heading) blocks.push(<h3 className="pt-1 text-[14px] font-semibold text-ink" key={blocks.length}>{cleanMarkdown(heading[1])}</h3>);
    else if (line && !/^[-*_]{3,}$/.test(line)) blocks.push(<p key={blocks.length}>{cleanMarkdown(line)}</p>);
  }
  flush();
  return (
    <div className="scroll-area max-h-[min(52vh,440px)] space-y-3 overflow-y-auto rounded-[10px] border border-line bg-elevated px-4 py-3 text-[13px] leading-relaxed text-body"
      role="region" aria-label="Cambios de la versión" tabIndex={0}>{blocks}</div>
  );
}

/** The same details are available from the popup, the title bar and Settings. */
export function AppUpdateNotice() {
  const desktop = useApp((s) => s.info?.desktop ?? false);
  const immersive = useApp((s) => s.immersive);
  const picker = useApp((s) => s.pickerTrack);
  const update = useApp((s) => s.appUpdate);
  const busy = useApp((s) => s.appUpdateBusy);
  const open = useApp((s) => s.updateDetailsOpen);
  const setOpen = useApp((s) => s.setUpdateDetailsOpen);
  const load = useApp((s) => s.loadAppUpdate);
  const install = useApp((s) => s.installAppUpdate);
  const notify = useApp((s) => s.notify);

  useEffect(() => {
    if (!desktop || update?.storeManaged) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void load();
    }, 30 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [desktop, update?.storeManaged, load]);

  useEffect(() => {
    if (!desktop || immersive || picker || !update?.available || update.storeManaged) return;
    const announce = () => {
      if (!document.hidden && firstAnnouncement(update.latest)) setOpen(true);
    };
    announce();
    document.addEventListener("visibilitychange", announce);
    return () => document.removeEventListener("visibilitychange", announce);
  }, [desktop, immersive, picker, update?.available, update?.latest, update?.storeManaged, setOpen]);

  if (!update || update.storeManaged || !update.latest) return null;

  const openRelease = () => {
    void api.openExternal(update.url).catch(() => notify("error", "No se pudo abrir la publicación."));
  };

  return (
    <Modal open={open} onOpenChange={setOpen} width="max-w-[620px]"
      title={update.available ? "Stefani " + update.latest + " disponible" : "Novedades de Stefani " + update.latest}
      description={"Versión instalada: " + update.current}
      footer={<>
        <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>{update.available ? "Ahora no" : "Cerrar novedades"}</Button>
        {update.available && <Button size="sm" variant="primary" disabled={busy}
          icon={<Download size={15} />} onClick={() => void install()}>
          {busy ? "Descargando…" : "Actualizar"}
        </Button>}
      </>}>
      {update.notes ? <Changelog notes={update.notes} /> : <p className="text-[13px] text-body">
        No se pudieron cargar las novedades aquí. Puedes leerlas en GitHub.
      </p>}
      <Button size="sm" variant="ghost" className="mt-2" icon={<ExternalLink size={14} />} onClick={openRelease}>
        Ver publicación en GitHub
      </Button>
      {update.available && <p className="mt-2 text-[11.5px] text-muted">
        En Windows, Stefani se cierra cuando se abre el instalador. La actualización no empieza hasta que pulses Actualizar.
      </p>}
    </Modal>
  );
}
