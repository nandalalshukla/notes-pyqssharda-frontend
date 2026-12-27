"use client";

import { Listbox, ListboxButton, ListboxOption, ListboxOptions } from "@headlessui/react";
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";

interface FilterDropdownProps {
  label: string;
  value: string | null;
  options: string[];
  onChange: (value: string | null) => void;
  name?: string;
  optionLabel?: (value: string) => string;
  activeClass?: string;
}

export function FilterDropdown({
  label,
  value,
  options,
  onChange,
  name,
  optionLabel = (option) => option,
  activeClass = "border-primary/50 bg-primary/10",
}: FilterDropdownProps) {
  const values = value && !options.includes(value) ? [value, ...options] : options;
  const selectedLabel = value ? optionLabel(value) : name === "type" ? "All types" : label;

  return (
    <Listbox value={value ?? ""} onChange={(next) => onChange(next || null)} name={name}>
      <div
        className={cn(
          "flex h-10 min-w-0 items-center rounded-full border bg-card text-sm font-medium transition-colors hover:border-primary/50 focus-within:ring-2 focus-within:ring-primary/50",
          value ? activeClass : "border-border",
        )}
      >
        <ListboxButton
          type="button"
          aria-label={`${label}: ${value ? selectedLabel : "All"}`}
          className={cn(
            "group flex h-full min-w-0 flex-1 cursor-pointer items-center justify-between gap-1 rounded-full text-left outline-none",
            value ? "pl-3" : "pr-3 pl-4",
          )}
        >
          <span className="truncate">{selectedLabel}</span>
          <ChevronDown
            className="size-4 shrink-0 text-muted-foreground group-data-open:rotate-180 motion-safe:transition-transform"
            aria-hidden="true"
          />
        </ListboxButton>
        {value && (
          <button
            type="button"
            aria-label={`Clear ${label.toLowerCase()}`}
            onClick={() => onChange(null)}
            className="mr-0.5 grid size-7 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-card hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>
      <ListboxOptions
        anchor={{ to: "bottom start", gap: 8, padding: 12 }}
        modal={false}
        transition
        aria-label={label}
        // Headless UI uses this cap when calculating the available viewport height.
        className="z-50 w-[max(var(--button-width),13rem)] max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover p-1.5 text-sm text-popover-foreground shadow-soft-lg outline-none [--anchor-max-height:calc(16rem-2px)] motion-safe:transition-[opacity,scale] motion-safe:duration-150 motion-safe:ease-out data-closed:scale-95 data-closed:opacity-0"
      >
        {["", ...values].map((option) => (
          <ListboxOption
            key={option}
            value={option}
            className="group flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2 font-medium transition-colors data-focus:bg-secondary data-selected:bg-primary/10 data-selected:font-semibold data-selected:text-primary data-selected:data-focus:bg-primary/15"
          >
            <span className="min-w-0 wrap-break-word">
              {option ? optionLabel(option) : `All ${label.toLowerCase()}s`}
            </span>
            <Check className="size-4 shrink-0 opacity-0 group-data-selected:opacity-100" aria-hidden="true" />
          </ListboxOption>
        ))}
      </ListboxOptions>
    </Listbox>
  );
}
