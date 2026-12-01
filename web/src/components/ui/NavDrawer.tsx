import { Drawer } from "@base-ui/react/drawer";
import { useRef, type ReactNode, type Ref } from "react";

export interface NavDrawerProps {
  open: boolean;
  onClose: () => void;
  returnFocus: () => HTMLElement | null;
  contentRef?: Ref<HTMLDivElement>;
  children: ReactNode;
}

export function NavDrawer({ open, onClose, returnFocus, contentRef, children }: NavDrawerProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  return (
    <Drawer.Root
      open={open}
      swipeDirection="left"
      onOpenChange={(next, details) => {
        if (next || (details.reason === "escape-key" && details.event.defaultPrevented)) return;
        onClose();
      }}
    >
      <Drawer.Portal>
        <Drawer.Backdrop className="fixed inset-x-0 top-(--topbar-height) bottom-0 z-scrim bg-scrim opacity-[calc(1-var(--drawer-swipe-progress,0))] data-ending-style:opacity-0 data-starting-style:opacity-0 data-swiping:duration-0 motion-safe:transition-opacity motion-safe:duration-(--duration-normal) motion-safe:ease-out" />
        <Drawer.Viewport className="fixed inset-x-0 top-(--topbar-height) bottom-0 z-drawer">
          <Drawer.Popup
            ref={popupRef}
            className="flex h-full w-[calc(var(--nav-width)+1rem)] transform-[translateX(var(--drawer-swipe-movement-x,0))] flex-col rounded-tr-xl bg-canvas shadow-lg outline-none data-ending-style:transform-[translateX(-1.5rem)] data-ending-style:opacity-0 data-starting-style:transform-[translateX(-1.5rem)] data-starting-style:opacity-0 data-swiping:duration-0 data-swiping:select-none motion-safe:transition-[transform,opacity] motion-safe:duration-(--duration-normal) motion-safe:ease-out"
            initialFocus={() =>
              popupRef.current?.querySelector<HTMLElement>("[data-drawer-content] :is(button, a)") ?? true
            }
            finalFocus={() => returnFocus() ?? true}
          >
            <Drawer.Title className="sr-only">Navigation</Drawer.Title>
            <Drawer.Close className="absolute top-1 right-1 z-above size-px overflow-hidden rounded-md bg-canvas px-2 py-1 whitespace-nowrap [clip-path:inset(50%)] focus-visible:size-auto focus-visible:overflow-visible focus-visible:[clip-path:none]">
              Close the navigation
            </Drawer.Close>
            <Drawer.Content
              ref={contentRef}
              data-drawer-content
              className="min-h-0 flex-1 touch-pan-y [scrollbar-gutter:stable] overflow-x-hidden overflow-y-auto [grid-area:nav]"
            >
              {children}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
