"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { librarySections } from "@/components/library/librarySections";
import { Skeleton } from "@/components/ui";
import { getAllNotes, type Note } from "@/lib/api/notes/notes.api";
import { getAllPyqs, type Pyq } from "@/lib/api/pyqs/pyqs.api";
import { getAllSyllabus, type Syllabus } from "@/lib/api/syllabus/syllabus.api";

type ResourceType = keyof typeof librarySections;
type RecentResource = { type: ResourceType; item: Note | Pyq | Syllabus };

function approvedItems(type: ResourceType, items: RecentResource["item"][]) {
  return items
    .filter((item) => item.status === "approved")
    .slice(0, 3)
    .map((item) => ({ type, item }));
}

async function fetchRecent() {
  const results = await Promise.allSettled([
    getAllNotes().then(({ notes }) => approvedItems("notes", notes)),
    getAllPyqs().then(({ pyqs }) => approvedItems("pyqs", pyqs)),
    getAllSyllabus().then(({ syllabus }) => approvedItems("syllabus", syllabus)),
  ]);

  const items = results.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  items.sort((a, b) => Date.parse(b.item.createdAt) - Date.parse(a.item.createdAt));
  return { items, incomplete: results.some((result) => result.status === "rejected") };
}

export default function HomeContentShowcase() {
  const [recent, setRecent] = useState<Awaited<ReturnType<typeof fetchRecent>> | null>(null);

  useEffect(() => {
    let active = true;
    fetchRecent().then((data) => {
      if (active) setRecent(data);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section aria-labelledby="recent-resources" className="mt-8">
      <h2 id="recent-resources" className="mb-3 text-xl font-bold tracking-tight">
        Recently added
      </h2>
      <div className="divide-y divide-border rounded-2xl border border-border bg-card shadow-soft-sm">
        {!recent ? (
          <div role="status" className="space-y-5 p-5">
            <span className="sr-only">Loading recent resources</span>
            {[1, 2, 3].map((i) => <Skeleton key={i} className="h-12 rounded-xl" />)}
          </div>
        ) : (
          <>
            {recent.items.map(({ type, item }) => {
              const { Icon, label, color } = librarySections[type];
              const details = [
                label,
                item.courseCode,
                item.program,
                item.semester > 0 && `Sem ${item.semester}`,
                item.year,
              ].filter(Boolean);

              return (
                <Link
                  key={`${type}-${item._id}`}
                  href={`/library/${type}/${item._id}`}
                  className="flex items-center gap-3 px-4 py-4 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-secondary/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:gap-4 sm:px-5"
                >
                  <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${color}`}>
                    <Icon size={20} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold break-words">{item.title || item.courseName}</span>
                    <span className="mt-1 block text-sm break-words text-muted-foreground">
                      {details.join(" \u00b7 ")}
                    </span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              );
            })}
            {recent.incomplete && (
              <p role="status" className="p-5 text-sm text-muted-foreground">
                {recent.items.length ? "Some recent resources are unavailable." : "Recent resources are unavailable."}
                {" "}Browse the collections above.
              </p>
            )}
            {!recent.incomplete && recent.items.length === 0 && (
              <p className="p-5 text-sm text-muted-foreground">No recent uploads yet.</p>
            )}
          </>
        )}
      </div>
    </section>
  );
}
