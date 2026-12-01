export const DEFAULT_UNDO_SEND_DELAY_MS = 5000;
export const UNDO_SEND_CHOICES_S = [5, 10, 20, 30] as const;
export const MAX_UNDO_SEND_DELAY_MS = 30_000;

let delayMs = DEFAULT_UNDO_SEND_DELAY_MS;

export function getUndoSendDelay(): number {
  return delayMs;
}

export function setUndoSendDelay(ms: number): void {
  delayMs = Number.isFinite(ms)
    ? Math.min(MAX_UNDO_SEND_DELAY_MS, Math.max(0, Math.round(ms)))
    : DEFAULT_UNDO_SEND_DELAY_MS;
}
