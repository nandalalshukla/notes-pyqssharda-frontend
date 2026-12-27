"use client";

import { ResourceLibraryPage } from "@/components/library/ResourceLibraryPage";
import { localCatalog } from "@/components/library/libraryCatalog";

export default function SyllabusPage() {
  return (
    <ResourceLibraryPage
      hideIntro
      section="syllabus"
      heading={{ prefix: "Sharda University ", highlight: "Syllabus" }}
      description="Browse and search Sharda University syllabus documents for B.Tech CS courses by semester and course code. Sign in to open a syllabus."
      items={localCatalog.syllabus}
      programOptions={["B.Tech CS"]}
      programLabel="B.Tech CS"
      noun={{ singular: "Syllabus", plural: "Syllabus" }}
      codePlaceholder="e.g. CSE251"
    />
  );
}
