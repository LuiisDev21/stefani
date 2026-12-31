import { useApp } from "../../stores/appStore";
import { haptic } from "../../lib/haptics";
import { MOBILE_TABS, type MobileTab } from "./MobileTabBar";

export function MobileNavRail({
  active,
  onSelect,
}: {
  active: MobileTab | null;
  onSelect: (tab: MobileTab) => void;
}) {
  const go = useApp((state) => state.go);

  const select = (tab: MobileTab) => {
    haptic("selection");
    if (tab !== "search") go(tab);
    onSelect(tab);
  };

  return (
    <nav className="m-railnav" aria-label="Navegación principal">
      {MOBILE_TABS.map(({ id, label, icon: Icon }) => {
        const current = active === id;
        return (
          <button
            key={id}
            type="button"
            className="m-railnav-item"
            aria-current={current ? "page" : undefined}
            aria-label={label}
            title={label}
            data-min-target="48"
            onClick={() => select(id)}
          >
            <span className="m-railnav-icon" aria-hidden="true">
              <Icon size={21} strokeWidth={current ? 2.2 : 1.8} />
            </span>
            <span className="m-railnav-label">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
