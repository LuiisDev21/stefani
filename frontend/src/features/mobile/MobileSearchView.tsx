import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { useApp } from "../../stores/appStore";
import { MobileTrackList } from "./MobileTrackList";
import { MobileMediaRail } from "./MobileMediaRail";

export function MobileSearchView() {
  const search = useApp((state) => state.search);
  const searching = useApp((state) => state.searching);
  const result = useApp((state) => state.searchResult);
  const clearSearch = useApp((state) => state.clearSearch);
  const storeQuery = useApp((state) => state.searchQuery);
  const recently = useApp((state) => state.recently);
  const library = useApp((state) => state.library);

  const [query, setQuery] = useState(() => useApp.getState().searchQuery);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const onChange = (value: string) => {
    setQuery(value);
    if (timer.current) window.clearTimeout(timer.current);
    if (!value.trim()) {
      clearSearch();
      return;
    }
    timer.current = window.setTimeout(() => void search(value), 350);
  };

  const trimmed = query.trim();
  const queryIsCurrent = storeQuery.trim() === trimmed;
  const settled = Boolean(result && result.query.trim() === trimmed);
  const pending = trimmed.length > 0 && (searching || !queryIsCurrent);
  const failed = trimmed.length > 0 && !searching && queryIsCurrent && !settled;
  const items = settled ? result?.items ?? [] : [];

  return (
    <div className="m-search">
      <div className="m-search-field">
        <Search size={18} aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Canciones, artistas o álbumes"
          aria-label="Buscar canciones"
          enterKeyHint="search"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
        {query ? (
          <button
            type="button"
            className="m-icon-btn m-search-clear"
            aria-label="Limpiar búsqueda"
            onClick={() => {
              setQuery("");
              clearSearch();
              inputRef.current?.focus();
            }}
          >
            <X size={18} aria-hidden="true" />
          </button>
        ) : null}
      </div>

      {!trimmed ? (
        <div className="m-search-idle">
          {recently.length > 0 ? (
            <section className="m-section" aria-label="Escuchado hace poco">
              <div className="m-section-head">
                <h2>Escuchado hace poco</h2>
              </div>
              <MobileMediaRail tracks={recently.slice(0, 8)} />
            </section>
          ) : null}
          {library.length > 0 ? (
            <section className="m-section" aria-label="Tu biblioteca">
              <div className="m-section-head">
                <h2>Tu biblioteca</h2>
              </div>
              <MobileTrackList tracks={library.slice(0, 6)} />
            </section>
          ) : null}
        </div>
      ) : null}

      {pending ? (
        <div className="m-skeleton-list" role="status" aria-busy="true" aria-label="Buscando canciones">
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className="m-skeleton-row">
              <span className="m-skeleton-art" />
              <span className="m-skeleton-text">
                <span className="m-skeleton-line" />
                <span className="m-skeleton-line m-skeleton-line-short" />
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {trimmed && settled && items.length > 0 ? (
        <section className="m-section" aria-label="Resultados">
          <div className="m-section-head">
            <h2>Resultados</h2>
          </div>
          <MobileTrackList tracks={items} />
        </section>
      ) : null}

      {failed ? (
        <div className="m-empty-wrap">
          <p className="m-empty-title">No se pudo buscar</p>
          <p className="m-empty-copy">Revisa la conexión e inténtalo de nuevo.</p>
          <button type="button" className="m-retry" onClick={() => void search(trimmed)}>
            Reintentar
          </button>
        </div>
      ) : null}

      {trimmed && settled && items.length === 0 ? (
        <div className="m-empty-wrap">
          <p className="m-empty-title">Sin resultados para «{trimmed}»</p>
          <p className="m-empty-copy">Revisa la ortografía o prueba con otro título o artista.</p>
        </div>
      ) : null}
    </div>
  );
}
