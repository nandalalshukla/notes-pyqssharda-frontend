import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Bell, ChevronDown } from "lucide-react";
import { FiPlus } from "react-icons/fi";
import { RelatedGuides } from "@/components/blog/RelatedGuides";
import HomeContentShowcase from "@/components/HomeContentShowcase";
import LibrarySearch from "@/components/library/LibrarySearch";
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

const upcoming = [
  { title: "New Notes", subtitle: "Latest unit uploads", color: "bg-accent-coral text-accent-coral-foreground" },
  { title: "Exam Schedule", subtitle: "End-term exam dates", color: "bg-accent-sky text-accent-sky-foreground" },
  { title: "Exam Results", subtitle: "Mid-term result updates", color: "bg-primary text-primary-foreground" },
  { title: "Holiday List", subtitle: "Upcoming campus holidays", color: "bg-accent-mint text-accent-mint-foreground" },
];

export default function HomePage() {
  return (
    <div className="mx-auto w-[calc(100%-2rem)] max-w-5xl pb-24 sm:w-[calc(100%-4rem)]">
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

      <header className="pt-12 pb-16 text-center">
        <h1 className="text-3xl font-black tracking-tight sm:text-5xl">Sharda Online Library</h1>
        <p className="mx-auto mt-5 max-w-3xl text-lg leading-8 text-muted-foreground">
          Find Sharda University notes, previous year question papers and syllabus PDFs in one place.
          Browse freely; sign in to open an individual resource.
        </p>
      </header>

      <Suspense fallback={<div className="h-32 rounded-2xl border border-border bg-card" />}>
        <LibrarySearch />
      </Suspense>

      <div className="mt-16 mb-6 flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight sm:text-2xl">Or browse from:</h2>
        <Link
          href="/dashboard?section=upload"
          data-active="true"
          aria-label="Contribute"
          className="feed-filter-pill new-post-pill shrink-0 cursor-pointer"
        >
          <FiPlus size={16} aria-hidden="true" />
          <span className="hidden sm:inline">Contribute</span>
        </Link>
      </div>
      <nav aria-label="Study materials" className="grid gap-4 sm:grid-cols-3 sm:gap-6">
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

      <HomeContentShowcase />

      <section aria-labelledby="library-updates" className="mt-16">
        <div className="mb-6 px-1.5 flex flex-wrap items-center gap-3 text-xl">
        
            <Bell size={20} aria-hidden="true" />
            Coming soon
          
        </div>
        <ul className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {upcoming.map(({ title, subtitle, color }) => (
            <li
              key={title}
              className={`relative flex min-h-64 flex-col justify-between overflow-hidden rounded-2xl p-6 shadow-soft-md transition-shadow hover:shadow-soft-lg ${color}`}
            >
              <div className="relative">
                <h3 className="mb-2 text-2xl leading-tight font-black">{title}</h3>
                <p className="font-bold opacity-80">{subtitle}</p>
              </div>
              <span className="relative mt-4 self-start rounded-full bg-card/90 p-2 text-foreground shadow-soft-sm backdrop-blur-sm">
                <ArrowRight size={20} aria-hidden="true" />
              </span>
              <span aria-hidden="true" className="pointer-events-none absolute -right-10 -bottom-10 size-40 rounded-full bg-white/20" />
            </li>
          ))}
        </ul>
      </section>

      <details className="group mt-16 rounded-2xl border border-border bg-card px-4 sm:px-5">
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
