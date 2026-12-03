import { useId } from "react";
import { Modal } from "../components/ui/Modal";
import { Button } from "../components/ui/Button";

export interface QuestionProps {
  open?: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  tone?: "primary" | "danger";
  onConfirm: () => void;
  onCancel: () => void;
}

export function Question({
  open = true,
  title,
  body,
  confirmLabel,
  tone = "primary",
  onConfirm,
  onCancel,
}: QuestionProps) {
  const id = useId();

  return (
    <Modal
      alert
      open={open}
      className="max-w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface-raised p-6 text-text shadow-lg"
      describedBy={`${id}-body`}
      onClose={onCancel}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onCancel();
        }
      }}
    >
      <Modal.Title className="text-xl">{title}</Modal.Title>
      <p id={`${id}-body`} className="mt-3 text-text-muted">
        {body}
      </p>
      <div className="mt-6 flex justify-end gap-2">
        <Button type="button" data-autofocus onClick={onCancel}>
          Cancel
        </Button>
        <Button type="button" variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}
