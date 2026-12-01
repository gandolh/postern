import { createContext, useContext, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

const SlotContext = createContext<HTMLElement | null>(null);
const SetSlotContext = createContext<((element: HTMLElement | null) => void) | null>(null);

export function StatusSlotProvider({ children }: { children: ReactNode }) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  return (
    <SetSlotContext.Provider value={setElement}>
      <SlotContext.Provider value={element}>{children}</SlotContext.Provider>
    </SetSlotContext.Provider>
  );
}

export function StatusSlot() {
  const setElement = useContext(SetSlotContext);
  return <div ref={setElement} className="flex items-center gap-2 empty:hidden" />;
}

export function TopBarStatus({ children }: { children: ReactNode }) {
  const element = useContext(SlotContext);
  return element ? createPortal(children, element) : null;
}
