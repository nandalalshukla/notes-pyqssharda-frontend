import Link from "next/link";
import { ArrowRight, ChevronDown, Plus, Search } from "lucide-react";
import { RelatedGuides } from "@/components/blog/RelatedGuides";
import HomeContentShowcase from "@/components/HomeContentShowcase";
import { librarySections } from "@/components/library/librarySections";
import { JsonLd } from "@/components/seo/JsonLd";
import { pageMetadata } from "@/lib/seo/metadata";
import { breadcrumbSchema, collectionSchema, faqSchema } from "@/lib/seo/structuredData";

export const metadata = pageMetadata(
  "Sharda Library: PYQs, Notes & Syllabus | Sharda Social",
  "Browse the Sharda student library for PYQs, notes and syllabus PDFs. Find study material and official e-library access guidance; sign in to open documents.",
  "/library",
);

const accessQuestions = [
  {
    question: "What is the Sharda online library?",
    answer:
      "Sharda Social offers free study materials for Sharda University students, including previous year question papers, semester notes and syllabus PDFs.",
  },
  {
    question: "Is the Sharda e-library free to use?",
    answer:
      "You can browse and search the library without an account. Sign in to open a paper, note or syllabus document.",
  },
];

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-6 pb-24 sm:px-6 sm:pt-9 lg:px-8">
      <JsonLd
        data={[
          collectionSchema({
            name: "Sharda Online Library",
            description: accessQuestions[0].answer,
            path: "/library",
          }),
          breadcrumbSchema([
            { name: "Home", path: "/" },
            { name: "Library", path: "/library" },
          ]),
          faqSchema(accessQuestions),
        ]}
      />

      <header className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
        <h1 className="text-2xl font-black tracking-tight sm:text-4xl">Sharda Library</h1>
        <Link
          href="/dashboard"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-sm font-semibold shadow-soft-sm transition-colors hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-primary sm:px-4"
        >
          <Plus size={18} aria-hidden="true" />
          Contribute
        </Link>
      </header>

      <nav aria-label="Study materials" className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        {Object.entries(librarySections).map(([type, { label, description, Icon, color }]) => (
          <Link
            key={type}
            href={`/library/${type}`}
            className={`group relative flex items-center gap-3 rounded-2xl p-4 shadow-soft-sm transition-shadow hover:shadow-soft-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary sm:flex-col sm:items-start sm:gap-5 sm:p-5 ${color}`}
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/40 sm:size-12">
              <Icon size={25} aria-hidden="true" />
            </span>
            <span className="flex-1">
              <span className="block text-xl leading-tight font-black tracking-tight sm:text-2xl">
                {label}
              </span>
              <span className="mt-0.5 block text-sm leading-5 font-medium sm:mt-1">
                {description}
              </span>
            </span>
            <ArrowRight
              aria-hidden="true"
              className="size-5 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-1 sm:absolute sm:top-6 sm:right-5 sm:size-6"
            />
          </Link>
        ))}
      </nav>

      <form
        role="search"
        action="/library/explore"
        className="mt-5 flex items-center gap-2 rounded-2xl border border-border bg-card py-1.5 pr-1.5 pl-3 shadow-soft-sm focus-within:ring-2 focus-within:ring-primary sm:gap-3 sm:pl-4"
      >
        <Search size={20} className="shrink-0 text-muted-foreground" aria-hidden="true" />
        <input
          type="search"
          name="q"
          aria-label="Search the library by subject or course code"
          placeholder="Subject or course code"
          required
          pattern=".*\S.*"
          className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none placeholder:text-muted-foreground"
        />
        <button
          type="submit"
          className="min-h-11 cursor-pointer rounded-xl bg-primary px-3 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-5"
        >
          Search
        </button>
      </form>

      <HomeContentShowcase />

      <details className="group mt-6 rounded-2xl border border-border bg-card px-4 sm:px-5">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 font-semibold focus-visible:outline-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
          Library access and university e-resources
          <ChevronDown className="size-5 shrink-0 group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="space-y-3 pb-5 text-sm leading-6 text-muted-foreground">
          {accessQuestions.map(({ question, answer }) => <p key={question}>{answer}</p>)}
          <p>
            For university subscriptions and library accounts, visit the{" "}
            <a className="font-semibold text-primary underline" href="https://sharda.ac.in/library">
              Sharda University Learning Resource Centre
            </a>{" "}
            or the{" "}
            <a className="font-semibold text-primary underline" href="https://sharda.ac.in/library/e_sources">
              official e-resources page
            </a>.
          </p>
        </div>
      </details>

      <RelatedGuides target="/library" />
    </div>
  );
}
