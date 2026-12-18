import * as Menu from "@radix-ui/react-dropdown-menu";
import { Ellipsis, Pencil, Trash2 } from "lucide-react";

export function PlaylistActions({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  const itemClass = "flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-[13px] outline-none data-highlighted:bg-surface";
  return (
    <Menu.Root modal={false}>
      <Menu.Trigger aria-label="Opciones de la lista" className="grid size-9 place-items-center rounded-lg text-body transition-colors hover:bg-card hover:text-ink focus-visible:ring-2 focus-visible:ring-accent">
        <Ellipsis size={19} aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content align="end" sideOffset={5} collisionPadding={10} className="z-30 min-w-40 rounded-[10px] border border-line bg-elevated p-1 text-ink shadow-xl">
          <Menu.Item className={itemClass} onSelect={onEdit}><Pencil size={14} /> Editar lista</Menu.Item>
          <Menu.Separator className="my-1 h-px bg-line" />
          <Menu.Item className={itemClass + " text-danger"} onSelect={onDelete}><Trash2 size={14} /> Eliminar lista</Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
