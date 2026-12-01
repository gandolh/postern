export const API_BASE = "/webmail-api";

export const STALWART_ACCOUNT_URL: string | undefined =
  (import.meta.env.VITE_STALWART_ACCOUNT_URL as string | undefined) ||
  (import.meta.env.DEV ? "http://127.0.0.1:18080/account/" : undefined);

export function redirectUri(): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).href;
}
