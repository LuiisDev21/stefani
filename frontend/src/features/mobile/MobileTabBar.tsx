import { House, Library, ListMusic, Search, Settings } from "lucide-react";
import { useApp } from "../../stores/appStore";

export type MobileTab = "home" | "search" | "library" | "playlists" | "settings";

const TABS: Array<{ id: MobileTab; label: string; icon: typeof House }> = [
  { id: "home", label: "Inicio", icon: House },
  { id: "search", label: "Buscar", icon: Search },
  { id: "library", label: "Biblioteca", icon: Library },
  { id: "playlists", label: "Listas", icon: ListMusic },
  { id: "settings", label: "Ajustes", icon: Settings },
];

export function MobileTabBar({
  active,
  onSelect,
}: {
  active: MobileTab | null;
  onSelect: (tab: MobileTab) => void;
}) {
  const go = useApp((state) => state.go);

  const select = (tab: MobileTab) => {
    if (tab !== "search") go(tab);
    onSelect(tab);
  };

  return (
    <nav className="m-tabbar" aria-label="Navegación principal">
      {TABS.map(({ id, label, icon: Icon }) => {
        const current = active === id;
        return (
          <button
            key={id}
            type="button"
            className="m-tab"
            aria-current={current ? "page" : undefined}
            onClick={() => select(id)}
          >
            <span className="m-tab-icon" aria-hidden="true">
              <Icon size={21} strokeWidth={current ? 2.2 : 1.8} />
            </span>
            <span className="m-tab-label">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
