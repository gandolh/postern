import type { Id } from "@postern/jmap";
import { Popover } from "../components/ui/Popover";
import { ArrowRightToLine, Plus, Search, Tag } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { filterLabels, labelChecks, validateLabelName, type LabelCheck } from "../actions/labels";
import { rolesFrom } from "../actions";
import { useJmap } from "../auth";
import { isComposingKey } from "../lib/ime";
import { IconButton } from "../shell/IconButton";
import type { LabelRoute } from "../shell/router";
import { isAllSelected, resolveConversations, scopeFor } from "./conversations";
import { LabelEditError } from "./labelEdits";
import type { Label } from "./labelsStore";
import { useLabelColor } from "./useLabelPrefs";
import { useLabels } from "./useLabels";
import { useLabelOps } from "./useLabelOps";
import { Button } from "../components/ui/Button";
import { Input, inputClass } from "../components/ui/Input";

export interface LabelMenuProps {
  conversationIds: readonly Id[];
  emailIds: readonly Id[];
  current: LabelRoute | null;
  mode?: "label" | "move";
  onDone?: () => void;
}

export function LabelMenu({ conversationIds, emailIds, current, mode = "label", onDone }: LabelMenuProps) {
  const [open, setOpen] = useState(false);
  const refocus = useRef(true);

  const close = (back: boolean) => {
    refocus.current = back;
    setOpen(false);
  };

  return (
    <div className="relative">
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          refocus.current = true;
          setOpen(next);
        }}
      >
        <Popover.Trigger
          disabled={conversationIds.length === 0}
          render={
            <IconButton
              label={mode === "move" ? "Move to" : "Labels"}
              icon={mode === "move" ? ArrowRightToLine : Tag}
            />
          }
        />
        <Popover.Popup
          positionerClassName="z-popup"
          className="w-72 max-w-[calc(100vw-1rem)] rounded-lg border border-border bg-surface-raised shadow-md"
          aria-label={mode === "move" ? "Move to" : "Labels"}
          initialFocus={false}
          finalFocus={() => refocus.current}
        >
          <LabelMenuPanel
            conversationIds={conversationIds}
            emailIds={emailIds}
            current={current}
            mode={mode}
            onDone={onDone}
            onClose={close}
          />
        </Popover.Popup>
      </Popover.Root>
    </div>
  );
}

export interface LabelMenuPopoverProps extends LabelMenuProps {
  open: boolean;
  onClose: () => void;
}

const TOP_CENTRE = { getBoundingClientRect: () => new DOMRect(window.innerWidth / 2, window.innerHeight * 0.2, 0, 0) };

export function LabelMenuPopover({ open, onClose, ...props }: LabelMenuPopoverProps) {
  const [anchor] = useState(() => document.activeElement?.closest("[role=row]") ?? TOP_CENTRE);
  const row = anchor !== TOP_CENTRE;
  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Popover.Popup
        positionerClassName="z-menu"
        anchor={anchor}
        align={row ? "start" : "center"}
        sideOffset={row ? 4 : 0}
        className="w-72 max-w-[calc(100vw-1rem)] rounded-lg border border-border bg-surface-raised shadow-md"
        aria-label={props.mode === "move" ? "Move to" : "Labels"}
        initialFocus={false}
        finalFocus={false}
      >
        <LabelMenuPanel {...props} onClose={() => onClose()} />
      </Popover.Popup>
    </Popover.Root>
  );
}

interface PanelProps extends LabelMenuProps {
  onClose: (refocus: boolean) => void;
}

type Mode = "label" | "move";

function optionsFor(labels: readonly Label[], mode: Mode, currentId: Id | undefined): Label[] {
  if (mode === "label") return labels.filter((l) => l.system === null);
  const wanted = new Set(["inbox", "spam", "trash"]);
  return labels.filter((l) => l.id !== currentId && (l.system === null || (l.system !== null && wanted.has(l.system))));
}

export function LabelMenuPanel({ conversationIds, current, mode = "label", onDone, onClose }: PanelProps) {
  const client = useJmap();
  const labels = useLabels();
  const ops = useLabelOps(current);
  const [query, setQuery] = useState("");
  const [checks, setChecks] = useState<ReadonlyMap<Id, LabelCheck>>(new Map());
  const [ready, setReady] = useState(mode === "move");
  const [creating, setCreating] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const currentId = useMemo(() => {
    if (!current) return undefined;
    return current.kind === "label" ? current.labelId : labels.system[current.view].label?.id;
  }, [current, labels.system]);
  const options = useMemo(() => optionsFor(labels.labels, mode, currentId), [labels.labels, mode, currentId]);
  const shown = useMemo(
    () =>
      filterLabels(
        options.map((l) => ({ ...l, title: l.title, path: l.system ? l.title : l.path })),
        query,
      ),
    [options, query],
  );
  const all = isAllSelected(conversationIds);

  const idsKey = conversationIds.join(",");
  useEffect(() => {
    if (mode !== "label") return;
    let live = true;
    void resolveConversations(client, conversationIds, { all }).then(
      (conversations) => {
        if (!live) return;
        const roles = rolesFrom(labels.store);
        setChecks(
          labelChecks(
            conversations,
            scopeFor(current, roles),
            options.map((l) => l.id),
          ),
        );
        setReady(true);
      },
      () => live && setReady(true),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey, mode, all]);

  useEffect(() => searchRef.current?.focus(), []);

  async function choose(label: { id: Id }) {
    if (mode === "move") {
      onClose(false);
      const outcome = await ops.move(conversationIds, label.id, { all });
      if (outcome !== "failed" && outcome !== "nothing") onDone?.();
      return;
    }
    const before = checks.get(label.id) ?? "unchecked";
    const on = before !== "checked";
    setChecks((c) => new Map(c).set(label.id, on ? "checked" : "unchecked"));
    const outcome = await ops.apply(conversationIds, label.id, on, { all });
    if (outcome === "failed") setChecks((c) => new Map(c).set(label.id, before));
    else onDone?.();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = [...(listRef.current?.querySelectorAll<HTMLElement>("[data-label-option]") ?? [])];
    const focusables = [searchRef.current, ...items].filter((el): el is HTMLElement => el !== null);
    const at = focusables.indexOf(document.activeElement as HTMLElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = focusables[(at + (event.key === "ArrowDown" ? 1 : -1) + focusables.length) % focusables.length];
      next?.focus();
    }
  }

  if (creating) {
    return (
      <div
        className="flex flex-col py-2"
        onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setCreating(false))}
      >
        <CreateForm
          initialName={query.trim()}
          mode={mode}
          onCancel={() => setCreating(false)}
          onCreate={async (name, parentId) => {
            const id = await ops.edits.create(name, parentId);
            if (mode === "move") {
              onClose(false);
              const outcome = await ops.move(conversationIds, id, { all });
              if (outcome !== "failed" && outcome !== "nothing") onDone?.();
            } else {
              setChecks((c) => new Map(c).set(id, "checked"));
              setCreating(false);
              setQuery("");
              const outcome = await ops.apply(conversationIds, id, true, { all });
              if (outcome !== "failed") onDone?.();
            }
          }}
        />
      </div>
    );
  }

  const heading = mode === "move" ? "Move to" : "Label as";
  return (
    <div className="flex flex-col py-2" onKeyDown={onKeyDown} role="group" aria-labelledby={titleId}>
      <p id={titleId} className="px-4 pt-1 pb-2 text-sm font-semibold text-text-muted">
        {heading}
      </p>
      <label className="mx-3 mb-2 flex items-center gap-2 rounded-md border border-border-strong px-2 text-text-muted focus-within:[outline:var(--focus-ring)] focus-within:outline-offset-1">
        <Search aria-hidden="true" />
        <input
          ref={searchRef}
          type="text"
          className="min-h-9 min-w-0 flex-1 bg-transparent text-md text-text focus:outline-none"
          placeholder={mode === "move" ? "Move to" : "Search labels"}
          aria-label={mode === "move" ? "Search for a label to move to" : "Search labels"}
          autoComplete="off"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            const [only] = shown;
            if (isComposingKey(e)) return;
            if (e.key === "Enter" && shown.length === 1 && only !== undefined && ready) {
              e.preventDefault();
              void choose(only);
            }
          }}
        />
      </label>
      <div
        ref={listRef}
        className="flex max-h-64 flex-col overflow-y-auto"
        role={mode === "move" ? "menu" : "group"}
        aria-label={mode === "move" ? "Destinations" : "Labels"}
      >
        {!ready ? (
          <p className="px-4 py-2 text-md text-text-muted">Loading…</p>
        ) : shown.length === 0 ? (
          <p className="px-4 py-2 text-md text-text-muted">
            {options.length === 0 ? "No labels yet" : "No labels match"}
          </p>
        ) : (
          shown.map((label) =>
            mode === "label" ? (
              <CheckOption
                key={label.id}
                label={label}
                check={checks.get(label.id) ?? "unchecked"}
                onToggle={() => void choose(label)}
              />
            ) : (
              <MoveOption key={label.id} label={label} onChoose={() => void choose(label)} />
            ),
          )
        )}
      </div>
      <button
        type="button"
        className="mt-1 flex min-h-10 cursor-pointer items-center gap-3 border-t border-border bg-transparent px-4 text-md text-text hover:bg-hover focus-visible:bg-hover focus-visible:[outline:var(--focus-ring)] focus-visible:-outline-offset-2"
        onClick={() => setCreating(true)}
      >
        <Plus aria-hidden="true" />
        Create new
      </button>
    </div>
  );
}

function Swatch({ id }: { id: Id }) {
  const color = useLabelColor(id);
  return (
    <Tag
      className="size-4 flex-none fill-[var(--label-fill,transparent)] text-[var(--label-color,var(--color-text-subtle))]"
      aria-hidden="true"
      data-label-color={color}
    />
  );
}

function CheckOption({
  label,
  check,
  onToggle,
}: {
  label: Pick<Label, "id" | "path">;
  check: LabelCheck;
  onToggle: () => void;
}) {
  return (
    <label className="flex min-h-9 cursor-pointer items-center gap-3 px-4 text-md text-text hover:bg-hover has-focus-visible:bg-hover">
      <input
        type="checkbox"
        data-label-option=""
        checked={check === "checked"}
        ref={(el) => {
          if (el) el.indeterminate = check === "indeterminate";
        }}
        onChange={onToggle}
      />
      <Swatch id={label.id} />
      <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">{label.path}</span>
    </label>
  );
}

function MoveOption({ label, onChoose }: { label: Pick<Label, "id" | "path">; onChoose: () => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      data-label-option=""
      className="flex min-h-9 w-full cursor-pointer items-center gap-3 bg-transparent px-4 text-start text-md text-text hover:bg-hover focus-visible:[outline:var(--focus-ring)] focus-visible:-outline-offset-2 has-focus-visible:bg-hover"
      onClick={onChoose}
    >
      <Swatch id={label.id} />
      <span className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">{label.path}</span>
    </button>
  );
}

interface CreateFormProps {
  initialName: string;
  mode: Mode;
  onCancel: () => void;
  onCreate: (name: string, parentId: Id | null) => Promise<void>;
}

function CreateForm({ initialName, mode, onCancel, onCreate }: CreateFormProps) {
  const labels = useLabels();
  const [name, setName] = useState(initialName);
  const [parentId, setParentId] = useState<Id | "">("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nameId = useId();
  const parentFieldId = useId();
  const parents = labels.labels.filter((l) => l.system === null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problem = validateLabelName(name, parentId || null, labels.labels);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await onCreate(name, parentId || null);
    } catch (err) {
      setError(err instanceof LabelEditError ? err.message : "Couldn't create the label. Try again.");
      setBusy(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-2 px-4 pt-2 pb-3 text-md [&_:is(input,select)]:min-h-9 [&_:is(input,select)]:text-md"
      onSubmit={(e) => void submit(e)}
    >
      <p className="px-0 pt-1 pb-2 text-sm font-semibold text-text-muted">New label</p>
      <label htmlFor={nameId}>Label name</label>
      <Input
        id={nameId}
        autoFocus
        value={name}
        onChange={(e) => (setName(e.target.value), setError(null))}
        autoComplete="off"
      />
      <label htmlFor={parentFieldId}>Nest label under</label>
      <select
        id={parentFieldId}
        className={inputClass()}
        value={parentId}
        onChange={(e) => setParentId(e.target.value)}
      >
        <option value="">(none)</option>
        {parents.map((l) => (
          <option key={l.id} value={l.id}>
            {l.path}
          </option>
        ))}
      </select>
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="quiet" type="button" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="primary" type="submit" disabled={busy}>
          {mode === "move" ? "Create and move" : "Create and apply"}
        </Button>
      </div>
    </form>
  );
}
