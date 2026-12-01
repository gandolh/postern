let input: HTMLInputElement | null = null;

export function registerSearchInput(el: HTMLInputElement | null): void {
  input = el;
}

export function focusSearch(): boolean {
  if (!input || !input.isConnected) return false;
  input.focus();
  input.select();
  return true;
}
