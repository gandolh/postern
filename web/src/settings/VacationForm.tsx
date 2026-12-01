import type { VacationResponse } from "@postern/jmap";
import { useEffect, useId, useState } from "react";
import { useJmap } from "../auth";
import { useFilters } from "../filters/store";
import { Switch } from "../components/ui/Switch";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { serverHas } from "./capability";
import { useSaved } from "./useSaved";
import { Input, inputClass } from "../components/ui/Input";

export const FILTERS_STOP_WARNING =
  "Your filters stop while the vacation responder is on: Stalwart runs one script at a time.";

const CAPABILITY = "urn:ietf:params:jmap:vacationresponse";

export function dateOnly(utc: string | null): string {
  return utc ? utc.slice(0, 10) : "";
}

export function toUtc(date: string, edge: "start" | "end"): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return `${date}T${edge === "start" ? "00:00:00" : "23:59:59"}Z`;
}

export function VacationForm() {
  const client = useJmap();
  const supported = serverHas(client, CAPABILITY);
  const [value, setValue] = useState<VacationResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const { note, save } = useSaved();
  const id = useId();
  const filters = useFilters();
  const [confirmOn, setConfirmOn] = useState(false);
  const [filtersNote, setFiltersNote] = useState<string | null>(null);

  useEffect(() => {
    if (!supported) return;
    const controller = new AbortController();
    client.vacationResponse.get({ signal: controller.signal }).then(
      (v) => setValue(v),
      (error: unknown) => {
        if (!controller.signal.aborted) setLoadError(error instanceof Error ? error.message : "unknown error");
      },
    );
    return () => controller.abort();
  }, [client, supported]);

  if (!supported) return null;
  if (loadError) {
    return (
      <section className="flex flex-col gap-3 border-t border-border pt-4" aria-labelledby={`${id}-h`}>
        <h2 id={`${id}-h`} className="m-0 text-lg font-semibold">
          Vacation responder
        </h2>
        <p role="alert">Could not load the vacation responder: {loadError}</p>
      </section>
    );
  }
  if (!value) {
    return (
      <section className="flex flex-col gap-3 border-t border-border pt-4" aria-labelledby={`${id}-h`} aria-busy="true">
        <h2 id={`${id}-h`} className="m-0 text-lg font-semibold">
          Vacation responder
        </h2>
        <p className="m-0 text-text-muted">Loading&hellip;</p>
      </section>
    );
  }

  const commit = (patch: Partial<Omit<VacationResponse, "id">>) => {
    const next = { ...value, ...patch };
    setValue(next);
    return save(() => client.vacationResponse.set(patch));
  };

  const loaded = filters.loaded;
  const hasFilters =
    loaded !== null &&
    loaded.scriptId !== null &&
    loaded.problem === null &&
    loaded.set.filters.length + loaded.set.blocked.length + loaded.set.includes.length > 0;

  const turnOn = async () => {
    setConfirmOn(false);
    setFiltersNote(null);
    if (await commit({ isEnabled: true })) void filters.store.load(true);
  };

  const turnOff = async () => {
    setFiltersNote(null);
    if (!(await commit({ isEnabled: false }))) return;
    await filters.store.load(true);
    const now = filters.store.getSnapshot().loaded;
    if (!now || now.scriptId === null || now.problem !== null || now.active) return;
    try {
      await filters.store.turnOn();
      setFiltersNote("Your filters are on again.");
    } catch (e) {
      setFiltersNote(
        `The vacation responder is off, but your filters didn't come back on (${e instanceof Error ? e.message : "unknown error"}). Turn them on in Settings, under Filters.`,
      );
    }
  };

  const toggle = (on: boolean) => {
    if (!on) void turnOff();
    else if (hasFilters) setConfirmOn(true);
    else void turnOn();
  };

  return (
    <section className="flex flex-col gap-3 border-t border-border pt-4" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="m-0 text-lg font-semibold">
        Vacation responder
      </h2>
      <Switch checked={value.isEnabled} onCheckedChange={toggle}>
        Vacation responder on
      </Switch>
      {hasFilters ? (
        <p className="m-0 text-text-muted">
          {value.isEnabled ? "Your filters are off while the vacation responder is on." : FILTERS_STOP_WARNING}
        </p>
      ) : null}
      {filtersNote ? (
        <p className="m-0 text-text-muted" role="status">
          {filtersNote}
        </p>
      ) : null}
      {confirmOn ? (
        <ConfirmDialog
          title="Turn on the vacation responder?"
          body={`${FILTERS_STOP_WARNING} They come back when you turn it off.`}
          confirmLabel="Turn it on"
          onConfirm={() => void turnOn()}
          onCancel={() => setConfirmOn(false)}
        />
      ) : null}
      <div className="flex flex-wrap gap-4">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-from`} className="m-0 text-md font-semibold">
            First day
          </label>
          <Input
            id={`${id}-from`}
            type="date"
            value={dateOnly(value.fromDate)}
            onChange={(e) => void commit({ fromDate: toUtc(e.target.value, "start") })}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${id}-to`} className="m-0 text-md font-semibold">
            Last day
          </label>
          <Input
            id={`${id}-to`}
            type="date"
            value={dateOnly(value.toDate)}
            min={dateOnly(value.fromDate)}
            onChange={(e) => void commit({ toDate: toUtc(e.target.value, "end") })}
          />
        </div>
      </div>
      <TextField
        id={`${id}-subject`}
        label="Subject"
        value={value.subject ?? ""}
        onCommit={(subject) => void commit({ subject: subject || null })}
      />
      <TextField
        id={`${id}-body`}
        label="Message"
        multiline
        value={value.textBody ?? ""}
        onCommit={(textBody) => void commit({ textBody: textBody || null })}
      />
      {note}
    </section>
  );
}

interface TextFieldProps {
  id: string;
  label: string;
  value: string;
  multiline?: boolean;
  onCommit: (value: string) => void;
}

export function TextField({ id, label, value, multiline, onCommit }: TextFieldProps) {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }
  const commit = () => {
    if (draft !== value) onCommit(draft);
  };
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="m-0 text-md font-semibold">
        {label}
      </label>
      {multiline ? (
        <textarea
          id={id}
          className={inputClass("resize-y")}
          rows={5}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
        />
      ) : (
        <Input id={id} type="text" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} />
      )}
    </div>
  );
}
