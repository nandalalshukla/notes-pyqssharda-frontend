import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { browseCollection, localMatches } from "./libraryCatalog";
import type { LibraryFilters, LibraryItem } from "./libraryFilters";
import { ResourceCard } from "./ResourceLibraryPage";
import { librarySections, type LibrarySection } from "./librarySections";

const pageSize = 6;

function CollectionResults({ type, filters }: { type: LibrarySection; filters: LibraryFilters }) {
  const { label, Icon, color } = librarySections[type];
  const [local] = useState(() => localMatches(type, filters));
  const [request, setRequest] = useState({ page: 1 });
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    browseCollection(type, { ...filters, page: request.page }, controller.signal, pageSize)
      .then((result) => {
        if (controller.signal.aborted) return;
        setItems((previous) => [...previous, ...result.items]);
        setTotal(result.total);
        setLoading(false);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setError(true);
        setLoading(false);
      });
    return () => controller.abort();
  }, [type, filters, request]);

  const visible = [...local, ...items].slice(0, request.page * pageSize);
  const count = local.length + (total ?? 0);
  const hasMore = visible.length < count;

  return (
    <section className="space-y-3">
      <h3 className="flex items-center gap-2 text-lg font-bold">
        <span className={`grid size-8 place-items-center rounded-xl ${color}`}>
          <Icon size={18} aria-hidden="true" />
        </span>
        {label}
        {total !== null && !error && (
          <span className="ml-auto text-sm font-medium text-muted-foreground">
            {count} {count === 1 ? "result" : "results"}
          </span>
        )}
      </h3>
      {visible.length > 0 && (
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
          {visible.map((item) => (
            <ResourceCard
              key={item.href ?? String(item.src)}
              section={type}
              item={item}
              filters={filters}
              showType
            />
          ))}
        </div>
      )}
      {loading && (
        <p role="status" className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          Searching {label}...
        </p>
      )}
      {error && (
        <p role="status" className="p-4 text-sm text-muted-foreground">
          {visible.length ? "Some results are unavailable." : "Could not load this collection."}
        </p>
      )}
      {!loading && !error && count === 0 && (
        <p className="text-sm text-muted-foreground">No matches. Try a different search or fewer filters.</p>
      )}
      {!loading && (hasMore || error) && (
        <button
          type="button"
          className="min-h-11 w-full cursor-pointer rounded-xl border border-border bg-card text-sm font-semibold text-primary hover:bg-secondary"
          onClick={() => {
            setLoading(true);
            setError(false);
            setRequest({ page: error ? request.page : request.page + 1 });
          }}
        >
          {error ? "Try again" : `Load more ${label}`}
        </button>
      )}
    </section>
  );
}

export function LibrarySearchResults({ filters, sections }: {
  filters: LibraryFilters;
  sections: LibrarySection[];
}) {
  return (
    <section aria-labelledby="search-results" className="mt-6 space-y-7">
      <h2 id="search-results" className="text-xl font-bold tracking-tight">Search results</h2>
      {sections.map((type) => <CollectionResults key={type} type={type} filters={filters} />)}
    </section>
  );
}
