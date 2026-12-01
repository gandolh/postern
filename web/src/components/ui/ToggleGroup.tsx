import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup as BaseToggleGroup } from "@base-ui/react/toggle-group";
import type { ReactNode } from "react";

export interface ToggleOption<Value extends string> {
  value: Value;
  label: ReactNode;
}

export interface ToggleGroupProps<Value extends string> {
  label: string;
  heading?: ReactNode;
  headingClassName?: string;
  options: readonly ToggleOption<Value>[];
  value: Value | null;
  onValueChange: (value: Value) => void;
  disabled?: boolean;
  className?: string;
  itemClassName?: string;
}

export function ToggleGroup<Value extends string>({
  label,
  heading,
  headingClassName,
  options,
  value,
  onValueChange,
  disabled,
  className,
  itemClassName,
}: ToggleGroupProps<Value>) {
  return (
    <BaseToggleGroup
      aria-label={label}
      value={value === null ? [] : [value]}
      disabled={disabled}
      onValueChange={(next) => {
        const chosen = options.find((option) => option.value === next[0]);
        if (chosen && chosen.value !== value) onValueChange(chosen.value);
      }}
      className={className}
    >
      {heading ? (
        <span className={headingClassName} aria-hidden="true">
          {heading}
        </span>
      ) : null}
      {options.map((option) => (
        <Toggle key={option.value} value={option.value} className={itemClassName}>
          {option.label}
        </Toggle>
      ))}
    </BaseToggleGroup>
  );
}
