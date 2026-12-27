import { BookOpen, ClipboardList, FileText } from "lucide-react";

export const librarySections = {
  notes: {
    label: "Notes",
    accent: "mint",
    viewLabel: "View Note",
    description: "Unit-wise study notes",
    Icon: BookOpen,
    color: "bg-accent-mint text-accent-mint-foreground",
  },
  pyqs: {
    label: "PYQs",
    accent: "coral",
    viewLabel: "View Paper",
    description: "Previous year question papers",
    Icon: FileText,
    color: "bg-accent-coral text-accent-coral-foreground",
  },
  syllabus: {
    label: "Syllabus",
    accent: "purple",
    viewLabel: "View Syllabus",
    description: "Course topics and units",
    Icon: ClipboardList,
    color: "bg-accent-purple text-accent-purple-foreground",
  },
} as const;

export type LibrarySection = keyof typeof librarySections;
export const sectionKeys = Object.keys(librarySections) as LibrarySection[];
