import type { LucideIcon } from "lucide-react";
import type { RowNoun } from "../actions/copy";
import { Inbox, RefreshCw, WifiOff } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";
import { Button } from "../components/ui/Button";

export function emptyLabelMessage(title: string, noun: RowNoun = "conversation"): string {
  return `No ${noun}s in ${title}`;
}

export interface EmptyStateProps {
  title: string;
  children?: ReactNode;
  icon?: LucideIcon;
}

export function EmptyState({ title, children, icon: Icon = Inbox }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <Icon className="mb-2 text-text-subtle [--icon-size:2.5rem] [--icon-stroke:1.25]" aria-hidden="true" />
      <p className="text-lg font-semibold">{title}</p>
      {children ? (
        <div className="flex max-w-[40ch] flex-col items-center gap-4 text-text-muted">{children}</div>
      ) : null}
    </div>
  );
}

const WIDTHS = [62, 48, 70, 55, 66, 44, 58, 51, 68, 46, 60, 53];

export interface ListSkeletonProps {
  rows?: number;
  animated?: boolean;
  label?: string;
}

export function ListSkeleton({ rows = 12, animated = true, label = "Loading conversations" }: ListSkeletonProps) {
  return (
    <div role={animated ? "status" : undefined} aria-label={animated ? label : undefined}>
      {Array.from({ length: rows }, (_, i) => (
        <div
          className="grid min-h-(--row-height) grid-cols-[2.5rem_minmax(0,1fr)_2.25rem] items-center border-b border-border py-1.5 pr-2 pl-1 max-sm:grid-cols-[2.75rem_minmax(0,1fr)_3rem]"
          key={i}
          aria-hidden="true"
        >
          <span className="ml-2.5 block size-4 rounded-sm bg-skeleton max-sm:ml-3" />
          <span className="flex flex-col gap-2.5 pl-1">
            <span className="block h-2.5 w-[34%] rounded-sm bg-skeleton" />
            <span className="block h-2.5 rounded-sm bg-skeleton" style={{ width: `${WIDTHS[i % WIDTHS.length]}%` }} />
            <span className="block h-2.5 w-[88%] rounded-sm bg-skeleton" />
          </span>
          <span className="block size-4 justify-self-center rounded-sm bg-skeleton" />
        </div>
      ))}
    </div>
  );
}

export function NavSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="in-data-[nav=rail]:hidden" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => (
        <div className="flex h-(--nav-item-height) items-center gap-3 pr-3 pl-(--nav-inset)" key={i}>
          <span className="block size-4.5 flex-none rounded-sm bg-skeleton" />
          <span
            className="block h-2.5 rounded-sm bg-skeleton"
            style={{ width: `${WIDTHS[(i + 3) % WIDTHS.length]}%` }}
          />
        </div>
      ))}
    </div>
  );
}

export interface ConnectionLostProps {
  onRetry?: () => void;
  title?: string;
  children?: ReactNode;
}

export function ConnectionLost({ onRetry, title = "Can't reach the mail server", children }: ConnectionLostProps) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center" role="alert">
      <WifiOff className="mb-2 text-text-subtle [--icon-size:2.5rem] [--icon-stroke:1.25]" aria-hidden="true" />
      <p className="text-lg font-semibold">{title}</p>
      <div className="flex max-w-[40ch] flex-col items-center gap-4 text-text-muted">
        {children ?? <p>Check your connection. Postern tries again when the connection comes back.</p>}
        {onRetry ? (
          <Button type="button" onClick={onRetry}>
            <RefreshCw aria-hidden="true" />
            Try again
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function subscribeOnline(listener: () => void): () => void {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

export function ConnectionBanner({
  offline,
  unreachable,
  onRetry,
}: {
  offline: boolean;
  unreachable: boolean;
  onRetry?: () => void;
}) {
  if (!offline && !unreachable) return null;
  return (
    <div
      className="flex min-h-11 flex-none items-center gap-3 rounded-lg bg-warning-soft py-2 pr-2 pl-4 text-on-warning-soft [&_p]:flex-[1_1_auto]"
      role="status"
    >
      <WifiOff aria-hidden="true" />
      <p>
        {offline
          ? "You're offline. Postern reconnects when your connection is back."
          : "Can't reach the mail server. Some counts may be out of date."}
      </p>
      {!offline && onRetry ? (
        <Button
          variant="quiet"
          type="button"
          className="font-semibold text-on-warning-soft underline hover:bg-transparent hover:text-on-warning-soft"
          onClick={onRetry}
        >
          Try again
        </Button>
      ) : null}
    </div>
  );
}
