import { BookOpen, ClipboardList, FileText } from "lucide-react";

export const librarySections = {
  notes: {
    label: "Notes",
    description: "Unit-wise study notes",
    Icon: BookOpen,
    color: "bg-accent-mint text-accent-mint-foreground",
  },
  pyqs: {
    label: "PYQs",
    description: "Previous year question papers",
    Icon: FileText,
    color: "bg-accent-coral text-accent-coral-foreground",
  },
  syllabus: {
    label: "Syllabus",
    description: "Course topics and units",
    Icon: ClipboardList,
    color: "bg-accent-purple text-accent-purple-foreground",
  },
};
