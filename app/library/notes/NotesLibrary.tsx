"use client";

import { ResourceLibraryPage } from "@/components/library/ResourceLibraryPage";
import { collectionSource } from "@/components/library/libraryCatalog";

const dataSource = collectionSource("notes");

export default function NotesPage() {
  return (
    <ResourceLibraryPage
      hideIntro
      section="notes"
      heading={{ prefix: "Sharda University ", highlight: "Notes" }}
      description="Browse and search Sharda University notes for B.Tech CS courses, organised by semester, course code and unit. Sign in to open a note."
      dataSource={dataSource}
      programOptions={["B.Tech CS"]}
      programLabel="B.Tech CS"
      noun={{ singular: "Note", plural: "Notes" }}
      codePlaceholder="e.g. CSE249"
    />
  );
}
