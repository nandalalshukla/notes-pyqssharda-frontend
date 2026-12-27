import NOTES2_DATA_2024_25 from "@/DATA/Notes/BtechCS/2ndSem";
import NOTES4_DATA_2024_25 from "@/DATA/Notes/BtechCS/4thSem";
import NOTES5_DATA_2024_25 from "@/DATA/Notes/BtechCS/5thSem";
import NOTES6_DATA_2024_25 from "@/DATA/Notes/BtechCS/6thSem";
import NOTES8_DATA_2024_25 from "@/DATA/Notes/BtechCS/8thSem";
import SYLLABUS2_DATA_2024_25 from "@/DATA/Syllabus/BtechCS/2ndSem";
import SYLLABUS4_DATA_2024_25 from "@/DATA/Syllabus/BtechCS/4thSem";
import SYLLABUS5_DATA_2024_25 from "@/DATA/Syllabus/BtechCS/5thSem";
import SYLLABUS6_DATA_2024_25 from "@/DATA/Syllabus/BtechCS/6thSem";
import { browseNotes, getNoteFilterOptions } from "@/lib/api/notes/notes.api";
import { browsePyqs, getPyqFilterOptions } from "@/lib/api/pyqs/pyqs.api";
import { browseSyllabus, getSyllabusFilterOptions } from "@/lib/api/syllabus/syllabus.api";
import type { LibraryDataSource, LibraryFilterOptions, LibraryPage } from "./ResourceLibraryPage";
import { matchesLibraryFilters, type LibraryFilters, type LibraryItem, type LibraryQuery } from "./libraryFilters";
import type { LibrarySection } from "./librarySections";

const localProgram = "B.Tech CS";
export const localCatalog: Record<LibrarySection, LibraryItem[]> = {
  notes: [
    ...NOTES2_DATA_2024_25,
    ...NOTES4_DATA_2024_25,
    ...NOTES5_DATA_2024_25,
    ...NOTES6_DATA_2024_25,
    ...NOTES8_DATA_2024_25,
  ],
  pyqs: [],
  syllabus: [
    ...SYLLABUS2_DATA_2024_25,
    ...SYLLABUS4_DATA_2024_25,
    ...SYLLABUS5_DATA_2024_25,
    ...SYLLABUS6_DATA_2024_25,
  ],
};

export function localMatches(type: LibrarySection, filters: LibraryFilters) {
  return localCatalog[type]
    .filter((item) => matchesLibraryFilters(item, filters, localProgram))
    .map((item) => ({ ...item, program: item.program ?? localProgram }));
}

const optionSources = {
  notes: getNoteFilterOptions,
  pyqs: getPyqFilterOptions,
  syllabus: getSyllabusFilterOptions,
};

export function mergeOptions(options: LibraryFilterOptions[]): LibraryFilterOptions {
  return {
    programs: [...new Set(options.flatMap((o) => o.programs))].sort(),
    years: [...new Set(options.flatMap((o) => o.years))].sort().reverse(),
    semesters: [...new Set(options.flatMap((o) => o.semesters))]
      .filter((value) => Number(value) > 0)
      .sort((a, b) => Number(a) - Number(b)),
  };
}

export function localOptions(type: LibrarySection): LibraryFilterOptions {
  const items = localCatalog[type];
  return {
    programs: items.map((item) => item.program ?? localProgram),
    years: items.map((item) => item.year),
    semesters: items.map((item) => String(item.semester)),
  };
}

export async function collectionOptions(type: LibrarySection) {
  const options = await optionSources[type]();
  return mergeOptions([localOptions(type), {
    ...options,
    semesters: options.semesters.map(String),
  }]);
}

export async function browseCollection(
  type: LibrarySection,
  query: LibraryQuery,
  signal: AbortSignal,
  limit = 24,
): Promise<LibraryPage> {
  const params = {
    page: query.page,
    limit,
    query: query.query || undefined,
    program: query.program || undefined,
    courseCode: query.courseCode || undefined,
    year: query.year || undefined,
    semester: query.semester || undefined,
  };
  const response = await (type === "notes" ? browseNotes(params, signal)
    : type === "pyqs" ? browsePyqs(params, signal)
    : browseSyllabus(params, signal));
  const docs = "notes" in response ? response.notes
    : "pyqs" in response ? response.pyqs
    : response.syllabuses;

  return {
    items: docs.map((doc) => ({
      subject: doc.courseName || doc.title,
      code: doc.courseCode,
      credits: 0,
      semester: doc.semester,
      year: doc.year || "Not stated",
      src: doc.fileUrl,
      program: doc.program,
      href: `/library/${type}/${doc._id}`,
    })),
    total: response.pagination.total,
    hasMore: response.pagination.hasMore,
  };
}

export function collectionSource(type: LibrarySection): LibraryDataSource {
  return {
    fetchPage: async (query, signal) => {
      const page = await browseCollection(type, query, signal);
      const local = localMatches(type, query);
      return {
        ...page,
        items: query.page === 1 ? [...local, ...page.items] : page.items,
        total: page.total + local.length,
      };
    },
    fetchFilterOptions: () => collectionOptions(type),
  };
}
