import { Menu as BaseMenu } from "@base-ui/react/menu";
import type { LucideIcon } from "lucide-react";
import { useRef, type ComponentProps, type Ref } from "react";
import { cn } from "../../lib/cn";
import { MENU_POPUP } from "./motion";
import { IconButton } from "../../shell/IconButton";

type PopupProps = ComponentProps<typeof BaseMenu.Popup>;
type PositionerProps = Pick<
  ComponentProps<typeof BaseMenu.Positioner>,
  "anchor" | "side" | "align" | "sideOffset" | "collisionPadding"
>;

export interface MenuPopupProps extends PopupProps, PositionerProps {
  positionerClassName?: string;
  container?: ComponentProps<typeof BaseMenu.Portal>["container"];
  ref?: Ref<HTMLDivElement>;
}

function MenuPopup({
  positionerClassName,
  container,
  anchor,
  side = "bottom",
  align = "start",
  sideOffset = 4,
  collisionPadding = 8,
  className,
  ...popup
}: MenuPopupProps) {
  return (
    <BaseMenu.Portal container={container}>
      <BaseMenu.Positioner
        className={positionerClassName}
        anchor={anchor}
        side={side}
        align={align}
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
      >
        <BaseMenu.Popup {...popup} className={cn(MENU_POPUP, className)} />
      </BaseMenu.Positioner>
    </BaseMenu.Portal>
  );
}

export const Menu = {
  Root: BaseMenu.Root,
  Trigger: BaseMenu.Trigger,
  Popup: MenuPopup,
  Item: BaseMenu.Item,
  CheckboxItem: BaseMenu.CheckboxItem,
  Separator: BaseMenu.Separator,
};

export interface MenuItem {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
}

export interface MenuButtonProps {
  label: string;
  icon: LucideIcon;
  items: readonly MenuItem[];
  align?: "start" | "end";
  className?: string;
}

export function MenuButton({ label, icon, items, align = "start", className }: MenuButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const chosen = useRef<MenuItem | null>(null);

  return (
    <div className={cn("relative", className)}>
      <Menu.Root modal={false}>
        <Menu.Trigger ref={buttonRef} render={<IconButton label={label} icon={icon} />} />
        <Menu.Popup
          positionerClassName="z-popup"
          align={align}
          className="flex min-w-48 flex-col rounded-lg border border-border bg-surface-raised py-2 shadow-md"
          aria-label={label}
          finalFocus={() => {
            const item = chosen.current;
            if (!item) return true;
            chosen.current = null;
            buttonRef.current?.focus();
            item.onSelect();
            return false;
          }}
        >
          {items.map((item) => (
            <Menu.Item
              key={item.label}
              className="block min-h-9 w-full cursor-pointer px-4 text-start text-md text-text select-none focus-visible:[outline:var(--focus-ring)] focus-visible:-outline-offset-2 data-disabled:cursor-not-allowed data-disabled:text-text-subtle data-highlighted:bg-hover"
              disabled={item.disabled}
              onClick={() => {
                chosen.current = item;
              }}
            >
              {item.label}
            </Menu.Item>
          ))}
        </Menu.Popup>
      </Menu.Root>
    </div>
  );
}
