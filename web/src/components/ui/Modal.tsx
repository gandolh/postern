import { AlertDialog } from "@base-ui/react/alert-dialog";
import { Dialog } from "@base-ui/react/dialog";
import { createContext, useCallback, useContext, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../../lib/cn";
import { DIALOG_BACKDROP, DIALOG_POPUP } from "./motion";

function isModal(element: Element): boolean {
  try {
    return element.matches("dialog:modal");
  } catch {
    return false;
  }
}

export function layerFor(from: Element): HTMLElement {
  for (let element = from.parentElement; element; element = element.parentElement) {
    if (isModal(element)) return element;
  }
  return Array.from(document.querySelectorAll("dialog")).filter(isModal).at(-1) ?? document.body;
}

export function useLayer(open: boolean): {
  anchor: (element: HTMLElement | null) => void;
  container: HTMLElement | null;
} {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const anchor = useCallback(
    (element: HTMLElement | null) => {
      if (element && open) setContainer(layerFor(element));
    },
    [open],
  );
  return { anchor, container };
}

export interface ModalProps {
  alert?: boolean;
  open?: boolean;
  onClose: () => void;
  dismissible?: boolean;
  disablePointerDismissal?: boolean;
  className: string;
  still?: boolean;
  describedBy?: string;
  initialFocus?: string;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
  children: ReactNode;
}

const POPUP =
  "fixed inset-0 z-modal m-auto h-fit max-h-[calc(100%-6px-2em)] w-fit max-w-[calc(100%-6px-2em)] overflow-auto outline-none";

export function Modal({
  alert = false,
  open = true,
  onClose,
  dismissible = true,
  disablePointerDismissal = false,
  className,
  still = false,
  describedBy,
  initialFocus = "[data-autofocus]",
  onKeyDown,
  children,
}: ModalProps) {
  const popupRef = useRef<HTMLDivElement>(null);
  const { anchor, container } = useLayer(open);

  const onOpenChange = (next: boolean, details: { reason: string; event: Event }) => {
    if (next || !dismissible || (details.reason === "escape-key" && details.event.defaultPrevented)) return;
    onClose();
  };
  const popup = {
    ref: popupRef,
    className: cn(POPUP, !still && DIALOG_POPUP, className),
    ...(describedBy ? { "aria-describedby": describedBy } : {}),
    initialFocus: () => popupRef.current?.querySelector<HTMLElement>(initialFocus) ?? true,
    onKeyDown,
  };

  return alert ? (
    <AlertDialog.Root open={open} onOpenChange={onOpenChange}>
      <span hidden ref={anchor} />
      <AlertDialog.Portal container={container}>
        <AlertDialog.Backdrop className={cn("fixed inset-0 z-modal bg-scrim", !still && DIALOG_BACKDROP)} />
        <AlertDialog.Popup {...popup}>
          <AlertContext.Provider value={true}>{children}</AlertContext.Provider>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  ) : (
    <Dialog.Root
      open={open}
      onOpenChange={onOpenChange}
      disablePointerDismissal={!dismissible || disablePointerDismissal}
    >
      <span hidden ref={anchor} />
      <Dialog.Portal container={container}>
        <Dialog.Backdrop className={cn("fixed inset-0 z-modal bg-scrim", !still && DIALOG_BACKDROP)} />
        <Dialog.Popup {...popup}>
          <AlertContext.Provider value={false}>{children}</AlertContext.Provider>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

const AlertContext = createContext(false);

function ModalTitle({ className, children }: { className?: string; children: ReactNode }) {
  const Title = useContext(AlertContext) ? AlertDialog.Title : Dialog.Title;
  return <Title className={className}>{children}</Title>;
}

Modal.Title = ModalTitle;
