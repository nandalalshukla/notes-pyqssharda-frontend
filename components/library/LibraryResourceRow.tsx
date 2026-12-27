import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { librarySections, type LibrarySection } from "./librarySections";

interface LibraryResourceRowProps {
  type: LibrarySection;
  title: string;
  href: string;
  code: string;
  program?: string;
  semester: number;
  year?: string;
}

export function LibraryResourceRow({
  type, title, href, code, program, semester, year,
}: LibraryResourceRowProps) {
  const { Icon, label, color } = librarySections[type];
  const details = [label, code, program, semester > 0 && `Sem ${semester}`, year].filter(Boolean);

  return (
    <Link
      href={href}
      className="flex items-center gap-3 px-4 py-4 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-secondary/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary sm:gap-4 sm:px-5"
    >
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${color}`}>
        <Icon size={20} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">{title}</span>
        <span className="mt-1 block text-sm break-words text-muted-foreground">
          {details.join(" \u00b7 ")}
        </span>
      </span>
      <ChevronRight size={18} className="shrink-0 text-muted-foreground" aria-hidden="true" />
    </Link>
  );
}
