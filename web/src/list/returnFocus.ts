import type { Id } from "@postern/jmap";

let opened: { id: Id; index: number } | null = null;
let pending: { removed: boolean } | null = null;

export function rememberOpened(id: Id, index: number): void {
  opened = { id, index };
}

export function requestReturnFocus(removed: boolean): void {
  pending = { removed };
}

export function takeReturnFocus(rows: readonly { id: Id }[]): Id | null {
  if (!pending) return null;
  const { removed } = pending;
  pending = null;
  const current = opened;
  if (!current || rows.length === 0) return null;
  const at = rows.findIndex((r) => r.id === current.id);
  const row = rows[at];
  if (!removed && row) return row.id;
  const rest = rows.filter((r) => r.id !== current.id);
  return rest[Math.min(removed && at >= 0 ? at : current.index, rest.length - 1)]?.id ?? null;
}
