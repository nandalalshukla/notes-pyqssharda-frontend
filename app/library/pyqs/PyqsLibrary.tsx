"use client";

import { ResourceLibraryPage } from "@/components/library/ResourceLibraryPage";
import { collectionSource } from "@/components/library/libraryCatalog";

const dataSource = collectionSource("pyqs");

export default function PyqsPage() {
  return (
    <ResourceLibraryPage
      hideIntro
      section="pyqs"
      heading={{ prefix: "Sharda University ", highlight: "PYQs" }}
      description="Find available Sharda University past exam papers by programme, semester, academic year or course code. Sign in to read or download a paper."
      dataSource={dataSource}
      programLabel="PYQ"
      noun={{ singular: "Paper", plural: "Papers" }}
      codePlaceholder="e.g. CSE252"
    />
  );
}
