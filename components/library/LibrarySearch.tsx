"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown, Search, SlidersHorizontal, X } from "lucide-react";
import { collectionOptions, localOptions, mergeOptions } from "./libraryCatalog";
import { readLibraryFilters, withLibraryFilters } from "./libraryFilterUrl";
import { emptyFilters, type LibraryFilters } from "./libraryFilters";
import { useLibraryFilters } from "./useLibraryFilters";
import { librarySections, sectionKeys, type LibrarySection } from "./librarySections";
import { FilterDropdown } from "./FilterDropdown";
import { LibrarySearchResults } from "./LibrarySearchResults";

type SearchType = LibrarySection | "all";

function useOptions() {
  const [options, setOptions] = useState(() => mergeOptions(sectionKeys.map(localOptions)));
  useEffect(() => {
    let active = true;
    const available = sectionKeys.map(localOptions);
    sectionKeys.forEach(async (type, index) => {
      try {
        const values = await collectionOptions(type);
        if (!active) return;
        available[index] = values;
        setOptions(mergeOptions(available));
      } catch {
        // Keep the local options and the other collections available.
      }
    });
    return () => {
      active = false;
    };
  }, []);
  return options;
}

/** The resource type is not a shared library filter, so it is written to the URL separately. */
function writeType(type: string | null) {
  const url = new URL(window.location.href);
  if (type) url.searchParams.set("type", type);
  else url.searchParams.delete("type");
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
}

function SearchForm({ filters, type, options, onChange }: {
  filters: LibraryFilters;
  type: SearchType;
  options: ReturnType<typeof useOptions>;
  onChange: (filters: LibraryFilters) => void;
}) {
  const hasFilters = type !== "all" || Boolean(filters.program || filters.courseCode || filters.year || filters.semester);
  const [expanded, setExpanded] = useState(hasFilters);
  const active = hasFilters || Boolean(filters.query);

  function updateFilter(change: Partial<LibraryFilters>) {
    onChange({ ...filters, ...change });
  }

  function clear() {
    setExpanded(false);
    writeType(null);
    onChange(emptyFilters);
  }

  return (
    <form
      id="search"
      role="search"
      aria-label="Search the library"
      onSubmit={(event) => event.preventDefault()}
      className="mx-auto w-full max-w-5xl scroll-mt-20 rounded-2xl border border-border bg-card shadow-soft-lg"
    >
      <div className="flex items-center gap-3 rounded-t-2xl border-b-2 border-dashed border-border px-6 py-4 focus-within:ring-2 focus-within:ring-inset focus-within:ring-primary sm:gap-4">
        <Search className="size-6 shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          type="search"
          name="q"
          value={filters.query}
          onChange={(event) => updateFilter({ query: event.target.value })}
          maxLength={100}
          aria-label="Search by subject, title or course code"
          placeholder="Search notes, PYQs, topics..."
          className="min-w-0 flex-1 bg-transparent text-lg text-foreground outline-none placeholder:text-muted-foreground"
        />
      </div>
      <div className="rounded-b-2xl bg-secondary px-4 py-3 sm:px-6">
        <div className="flex items-center justify-between gap-3 sm:hidden">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls="library-filters"
            onClick={() => setExpanded(!expanded)}
            className="flex min-h-10 cursor-pointer items-center gap-2 text-sm font-semibold"
          >
            <SlidersHorizontal className="size-4" aria-hidden="true" />
            Filters
            <ChevronDown className={`size-4 ${expanded ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
          {active && (
            <button type="button" onClick={clear} className="min-h-10 cursor-pointer text-sm font-semibold text-primary">
              Clear all
            </button>
          )}
        </div>
        <div
          id="library-filters"
          className={`grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-[1.05fr_1.35fr_1.2fr_1.1fr_1.25fr] ${expanded ? "mt-2 mb-1" : "hidden"} sm:my-0 sm:grid`}
        >
          <FilterDropdown
            name="type"
            label="Resource type"
            value={type === "all" ? null : type}
            options={sectionKeys}
            optionLabel={(key) => librarySections[key as LibrarySection].label}
            onChange={writeType}
          />
          <FilterDropdown
            label="Program"
            value={filters.program}
            options={options.programs}
            onChange={(program) => updateFilter({ program })}
          />
          <label className="col-span-2 flex h-10 min-w-0 items-center gap-2 rounded-full border border-border bg-card px-3 text-sm font-medium focus-within:ring-2 focus-within:ring-primary has-[input:not(:placeholder-shown)]:border-primary has-[input:not(:placeholder-shown)]:bg-primary/10 sm:col-span-1">
            <span className="text-muted-foreground">Code:</span>
            <input
              aria-label="Course code"
              value={filters.courseCode}
              onChange={(event) => updateFilter({ courseCode: event.target.value })}
              maxLength={100}
              placeholder="e.g. CSE101"
              className="min-w-0 flex-1 bg-transparent uppercase outline-none placeholder:normal-case"
            />
          </label>
          <FilterDropdown
            label="Year"
            value={filters.year}
            options={options.years}
            onChange={(year) => updateFilter({ year })}
          />
          <FilterDropdown
            label="Semester"
            value={filters.semester}
            options={options.semesters}
            optionLabel={(value) => `Semester ${value}`}
            onChange={(semester) => updateFilter({ semester })}
          />
          {active && (
            <button type="button" onClick={clear}
              className="hidden min-h-11 cursor-pointer items-center justify-center gap-1 text-sm font-semibold text-primary sm:flex lg:col-span-full lg:min-h-8 lg:justify-end">
              <X className="size-4" aria-hidden="true" />
              Clear all
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

export default function LibrarySearch() {
  const params = useSearchParams();
  const options = useOptions();
  const { filters, setFilters } = useLibraryFilters();
  const selected = sectionKeys.find((key) => key === params.get("type"));

  // Results wait for a pause in typing, so each keystroke doesn't start a request.
  const search = withLibraryFilters(selected ? `/library?type=${selected}` : "/library", filters);
  const [applied, setApplied] = useState(search);
  useEffect(() => {
    const timer = window.setTimeout(() => setApplied(search), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const results = useMemo(() => {
    const values = new URL(applied, "https://sharda.social").searchParams;
    const type = sectionKeys.find((key) => key === values.get("type"));
    const next = readLibraryFilters(values);
    return {
      filters: next,
      sections: type ? [type] : sectionKeys,
      active: Boolean(type) || Object.values(next).some(Boolean),
    };
  }, [applied]);

  return (
    <>
      <SearchForm filters={filters} type={selected ?? "all"} options={options} onChange={setFilters} />
      {results.active && (
        <LibrarySearchResults key={applied} filters={results.filters} sections={results.sections} />
      )}
    </>
  );
}
