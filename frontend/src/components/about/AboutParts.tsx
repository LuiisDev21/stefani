import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { api } from "../../lib/api";
import type { AboutArtist, AboutFact, AboutPhoto, AboutSource, TrackAbout } from "../../lib/types";
import { EmptyState } from "../ui/EmptyState";

// Pieces of AboutView. They live apart so the stateful component reads as a
// sequence of states and each block can be read (and measured) on its own.

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-start gap-2" role="alert">
      <p className="text-[12.5px] text-muted">
        No se pudo consultar la fuente. Revisa la conexión e inténtalo de nuevo.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-[3px] text-[11.5px] text-muted hover:text-ink"
      >
        <RefreshCw className="h-3 w-3" /> Reintentar
      </button>
    </div>
  );
}

export function AboutContent({
  about,
  loading,
  pending,
  onRefresh,
}: {
  about: TrackAbout;
  loading: boolean;
  pending: boolean;
  onRefresh: () => void;
}) {
  if (!about.available) {
    return (
      <EmptyState
        compact
        title="Sin fuentes verificadas"
        description={about.notice}
        actions={
          about.searchUrl ? (
            <button
              type="button"
              onClick={() => void api.openExternal(about.searchUrl)}
              className="rounded-full border border-line px-3 py-[5px] text-[12px] text-body hover:bg-elevated hover:text-ink"
            >
              Buscar en Wikipedia
            </button>
          ) : undefined
        }
      />
    );
  }

  const busy = loading || pending;

  return (
    <div className="flex h-full min-h-0 flex-col" data-about-state={about.generated ? "generated" : "source"}>
      <div className="flex items-center justify-end">
        <button
          type="button"
          onClick={onRefresh}
          disabled={busy}
          aria-label="Actualizar"
          title="Buscar de nuevo las fuentes y regenerar el resumen"
          className="inline-flex items-center gap-1 rounded-full px-1.5 py-[2px] text-[10.5px] text-faint hover:text-ink disabled:opacity-60"
        >
          <RefreshCw className={busy ? "h-3 w-3 animate-spin" : "h-3 w-3"} />
          {loading ? "Actualizando…" : pending ? "Redactando…" : "Actualizar"}
        </button>
      </div>

      {about.subject === "artist" || about.subject === "album" ? (
        <p
          role="note"
          className="mt-2 rounded-[10px] border border-line bg-elevated px-3 py-2 text-[11.5px] leading-[1.45] text-muted"
        >
          {about.subject === "artist"
            ? "No hay un artículo sobre esta canción: este texto trata sobre el artista."
            : "No hay un artículo sobre esta canción: este texto trata sobre el álbum."}
        </p>
      ) : null}

      <div className="mt-2 min-h-0 flex-1 overflow-y-auto pr-1">
        <PhotoGallery photos={about.photos} />
        {about.generated && about.summary ? (
          <SummaryBlocks about={about} />
        ) : (
          <ExcerptBlock about={about} pending={pending} />
        )}
        <FactsRow facts={about.facts} />
        <SourcesCredit sources={about.sources} generated={about.generated} />
        <ArtistRow artist={about.artist} />
      </div>
    </div>
  );
}

function SummaryBlocks({ about }: { about: TrackAbout }) {
  return (
    <>
      <p className="text-[13.5px] leading-[1.55] text-body">{about.summary}</p>
      {about.sections.map((section) => (
        <section key={section.kind} className="mt-3 border-t border-line/70 pt-3">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <h3 className="text-[12.5px] font-semibold text-ink">{section.title}</h3>
            <SourceLinks ids={section.sources} sources={about.sources} />
          </div>
          <p className="mt-1 text-[12.5px] leading-[1.55] text-body">{section.text}</p>
        </section>
      ))}
    </>
  );
}

function ExcerptBlock({ about, pending }: { about: TrackAbout; pending?: boolean }) {
  return (
    <>
      <p className="text-[10.5px] text-faint">Texto original de la fuente</p>
      <p className="mt-1 text-[13px] leading-[1.55] text-body">{about.excerpt}</p>
      {pending ? (
        <p className="mt-2 text-[11px] leading-[1.5] text-faint" role="status">
          Redactando el resumen con IA…
        </p>
      ) : about.notice ? (
        <p className="mt-2 text-[11px] leading-[1.5] text-faint">{about.notice}</p>
      ) : null}
      {about.excerptUrl ? (
        <button
          type="button"
          onClick={() => void api.openExternal(about.excerptUrl)}
          className="mt-2 text-[11.5px] text-ink underline underline-offset-2"
        >
          Leer en {about.sources.find((source) => source.url === about.excerptUrl)?.title ?? "la fuente"}
        </button>
      ) : null}
    </>
  );
}

function FactsRow({ facts }: { facts: AboutFact[] }) {
  if (facts.length === 0) return null;
  return (
    <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line/70 pt-3">
      {facts.map((fact) => (
        <span
          key={`${fact.label}-${fact.value}`}
          title={fact.label}
          className="rounded-full border border-line px-2 py-[2px] text-[10.5px] text-muted"
        >
          {fact.label}: {fact.value}
        </span>
      ))}
    </div>
  );
}

function SourcesCredit({ sources, generated }: { sources: AboutSource[]; generated: boolean }) {
  if (sources.length === 0) return null;
  return (
    <p className="mt-3 text-[10.5px] leading-[1.5] text-faint">
      {generated ? "Resumen redactado a partir de " : "Fuentes: "}
      {sources.map((source, index) => (
        <span key={source.id}>
          {index > 0 ? " · " : null}
          <button
            type="button"
            onClick={() => void api.openExternal(source.url)}
            className="underline decoration-dotted underline-offset-2 hover:text-ink"
          >
            {source.title}
          </button>
          {`, ${source.license}`}
        </span>
      ))}
    </p>
  );
}

function PhotoGallery({ photos }: { photos?: AboutPhoto[] }) {
  const list = (photos ?? []).slice(0, 4);
  if (list.length === 0) return null;
  const [lead, ...rest] = list;
  return (
    <div className="mb-3" data-testid="about-photos">
      <button
        type="button"
        title={`${lead.title}${lead.license ? ` · ${lead.license}` : ""}`}
        onClick={() => void api.openExternal(lead.page)}
        className="group relative block w-full overflow-hidden rounded-[10px] border border-line bg-card"
      >
        <img
          src={lead.url}
          alt={lead.title}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-40 w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
        <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2.5 pb-2 pt-8 text-left text-[10.5px] text-white/85">
          {lead.title}
        </span>
      </button>
      {rest.length > 0 ? (
        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
          {rest.map((photo) => (
            <button
              key={photo.url}
              type="button"
              title={`${photo.title}${photo.license ? ` · ${photo.license}` : ""}`}
              onClick={() => void api.openExternal(photo.page)}
              className="group overflow-hidden rounded-[7px] border border-line bg-card"
            >
              <img
                src={photo.url}
                alt={photo.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="h-20 w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
              />
            </button>
          ))}
        </div>
      ) : null}
      <p className="mt-1 text-[10px] leading-[1.4] text-faint">
        Fotos: Wikimedia Commons, con sus licencias y créditos en cada imagen.
      </p>
    </div>
  );
}

function ArtistBadge({ name, image }: { name: string; image?: string }) {
  const [failed, setFailed] = useState(false);
  if (image && !failed) {
    return (
      <img
        src={image}
        alt={`Foto de ${name}`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-11 w-11 shrink-0 rounded-full border border-line object-cover"
      />
    );
  }
  return (
    <div
      className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-line bg-card text-[11px] text-muted"
      aria-hidden="true"
    >
      {initials(name)}
    </div>
  );
}

function ArtistRow({ artist }: { artist?: AboutArtist | null }) {
  if (!artist) return null;
  return (
    <div className="mt-3 flex items-center gap-2.5 border-t border-line/70 pt-3">
      <ArtistBadge name={artist.name} image={artist.image} />
      <div className="min-w-0">
        <button
          type="button"
          onClick={() => void api.openExternal(artist.url)}
          className="text-left text-[13px] font-semibold text-ink hover:underline"
        >
          {artist.name}
        </button>
        <p className="line-clamp-2 text-[11.5px] leading-[1.45] text-faint">{artist.extract}</p>
      </div>
    </div>
  );
}

function SourceLinks({ ids, sources }: { ids: string[]; sources: AboutSource[] }) {
  return (
    <span className="flex flex-wrap gap-x-2">
      {ids.map((id) => {
        const source = sources.find((item) => item.id === id);
        if (!source) return null;
        return (
          <button
            key={id}
            type="button"
            onClick={() => void api.openExternal(source.url)}
            className="text-[10px] text-faint underline decoration-dotted underline-offset-2 hover:text-ink"
          >
            {source.title}
          </button>
        );
      })}
    </span>
  );
}

/** Two initials for the artist disc; no image request for a placeholder. */
function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
  return letters || "?";
}
