import * as Select from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "../../lib/cn";
import "./select-menu.css";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SelectMenuProps {
  id?: string;
  label: string;
  value: string;
  options: readonly SelectOption[];
  onValueChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  prefix?: string;
  className?: string;
}

/** One keyboard-accessible, themed menu for every selector in Stefani. */
export function SelectMenu({ id, label, value, options, onValueChange, placeholder, disabled, prefix, className }: SelectMenuProps) {
  return (
    <Select.Root value={value} onValueChange={onValueChange} disabled={disabled}>
      <Select.Trigger id={id} aria-label={label} className={cn("stefani-select-trigger", className)}>
        <span className="stefani-select-label">
          {prefix && <span className="stefani-select-prefix" aria-hidden="true">{prefix} </span>}
          <Select.Value placeholder={placeholder} />
        </span>
        <Select.Icon asChild><ChevronDown size={14} aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content position="popper" align="start" sideOffset={5} collisionPadding={10}
          className="stefani-select-content" data-stefani-select="">
          <Select.ScrollUpButton className="stefani-select-scroll"><ChevronUp size={14} /></Select.ScrollUpButton>
          <Select.Viewport className="stefani-select-viewport">
            {options.map(({ value, label, disabled }) => (
              <Select.Item key={value} value={value} disabled={disabled} className="stefani-select-item">
                <Select.ItemText>{label}</Select.ItemText>
                <Select.ItemIndicator className="stefani-select-check"><Check size={14} aria-hidden="true" /></Select.ItemIndicator>
              </Select.Item>
            ))}
          </Select.Viewport>
          <Select.ScrollDownButton className="stefani-select-scroll"><ChevronDown size={14} /></Select.ScrollDownButton>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  );
}
