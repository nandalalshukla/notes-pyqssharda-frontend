"use client";

import { useEffect, useState } from "react";
import { emptyFilters } from "@/components/library/libraryFilters";
import { ResourceCard } from "@/components/library/ResourceLibraryPage";
import type { LibrarySection } from "@/components/library/librarySections";
import { Skeleton } from "@/components/ui";
import { getAllNotes, type Note } from "@/lib/api/notes/notes.api";
import { getAllPyqs, type Pyq } from "@/lib/api/pyqs/pyqs.api";
import { getAllSyllabus, type Syllabus } from "@/lib/api/syllabus/syllabus.api";

type RecentResource = { type: LibrarySection; item: Note | Pyq | Syllabus };

function approvedItems(type: LibrarySection, items: RecentResource["item"][]) {
  return items
    .filter((item) => item.status === "approved")
    .slice(0, 3)
    .map((item) => ({ type, item }));
}

async function fetchRecent() {
  const results = await Promise.allSettled([
    getAllNotes().then(({ notes }) => approvedItems("notes", notes)),
    getAllPyqs().then(({ pyqs }) => approvedItems("pyqs", pyqs)),
    getAllSyllabus().then(({ syllabuses }) => approvedItems("syllabus", syllabuses)),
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
    <section aria-labelledby="recent-resources" className="mt-16">
      <h2 id="recent-resources" className="mb-6 text-xl font-bold tracking-tight">
        Recently added
      </h2>
      {!recent ? (
        <div role="status" className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
          <span className="sr-only">Loading recent resources</span>
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-64 rounded-xl" />)}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
            {recent.items.map(({ type, item }) => (
              <ResourceCard
                key={`${type}-${item._id}`}
                section={type}
                item={{
                  subject: item.title || item.courseName,
                  code: item.courseCode,
                  credits: 0,
                  semester: item.semester,
                  year: item.year || "Not stated",
                  src: item.fileUrl,
                  program: item.program,
                  href: `/library/${type}/${item._id}`,
                }}
                filters={emptyFilters}
                showType
              />
            ))}
          </div>
          {recent.incomplete && (
            <p role="status" className="mt-4 text-sm text-muted-foreground">
              {recent.items.length ? "Some recent resources are unavailable." : "Recent resources are unavailable."}
              {" "}Browse the collections above.
            </p>
          )}
          {!recent.incomplete && recent.items.length === 0 && (
            <p className="text-sm text-muted-foreground">No recent uploads yet.</p>
          )}
        </>
      )}
    </section>
  );
}
