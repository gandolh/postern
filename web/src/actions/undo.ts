export interface UndoEntry {
  label: string;
  undo: () => Promise<void>;
}

const MAX_PENDING = 20;

let pending: UndoEntry[] = [];
let last: UndoEntry | null = null;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of [...listeners]) listener();
}

export function setUndo(entry: UndoEntry): void {
  pending = [...pending.filter((e) => e !== entry), entry].slice(-MAX_PENDING);
  last = entry;
  notify();
}

export function clearUndo(entry?: UndoEntry): void {
  if (!entry) {
    if (pending.length === 0 && last === null) return;
    pending = [];
    last = null;
    notify();
    return;
  }
  if (!pending.includes(entry) && last !== entry) return;
  pending = pending.filter((e) => e !== entry);
  if (last === entry) last = null;
  notify();
}

export function peekUndo(): Pick<UndoEntry, "label"> | null {
  return last ? { label: last.label } : null;
}

export async function undoLast(): Promise<boolean> {
  const entry = last;
  if (!entry) return false;
  clearUndo(entry);
  await entry.undo();
  return true;
}

export async function runUndo(entry: UndoEntry): Promise<boolean> {
  if (!pending.includes(entry)) return false;
  clearUndo(entry);
  await entry.undo();
  return true;
}

export function subscribeUndo(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
