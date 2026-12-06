import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";
import ts from "typescript";
import { contentDisposition } from "../lib/server/contentDisposition.ts";

const id = "6afeb7958808e6ad5ccc0330";
const paper = {
  courseCode: "CSC 401",
  courseName: "IT’S “Security” — हिन्दी 📚 100% #1 & C++",
  title: "Notes",
  year: "2025-26",
  fileUrl: "https://example.org/paper.pdf",
};
const routes = [
  { type: "pyqs", param: "pyqId", lookup: "getPyqById" },
  { type: "notes", param: "noteId", lookup: "getNoteById" },
  { type: "syllabus", param: "syllabusId", lookup: "getSyllabusById" },
];

// Execute each actual route with only its external dependencies substituted;
// no Next server, credentials or network requests are needed.
function loadRoute(routePath, { auth = "authenticated", lookup = async () => paper, fetch } = {}) {
  const source = readFileSync(new URL(`../app/library/${routePath}/file/route.ts`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const exports = {};
  runInNewContext(outputText, {
    exports, Response, Headers, URL, URLSearchParams, Buffer, process,
    fetch: fetch ?? (async () => new Response("%PDF-1.7")),
    require(specifier) {
      if (specifier === "@/lib/server/auth") return {
        getServerAuthStatus: async () => auth,
        getServerAuthCookies: async () => ({ accessToken: "test-token" }),
      };
      if (specifier === "@/lib/server/contentDisposition") return { contentDisposition };
      if (specifier.startsWith("@/lib/api/")) {
        return Object.fromEntries(routes.map(({ lookup: name }) => [name, lookup]));
      }
      throw new Error(`Unexpected dependency: ${specifier}`);
    },
  });
  return exports.GET;
}

function request(url, headers) {
  const nextUrl = new URL(url, "https://www.sharda.social");
  return { url: nextUrl.href, nextUrl, headers: new Headers(headers) };
}

for (const route of routes) {
  const routePath = `${route.type}/[${route.param}]`;
  const params = { params: Promise.resolve({ [route.param]: id }) };

  test(`${route.type}: Unicode and punctuation work inline, downloaded, and with byte ranges`, async () => {
    for (const download of [false, true]) {
      const GET = loadRoute(routePath, {
        fetch: async (url, options) => {
          assert.equal(url, paper.fileUrl);
          assert.equal(options.headers.Range, "bytes=0-7");
          return new Response("%PDF-1.7", {
            status: 206,
            headers: { "Content-Range": "bytes 0-7/100", "Content-Length": "8" },
          });
        },
      });
      const response = await GET(request(`/library/${route.type}/${id}/file${download ? "?download=1" : ""}`, { Range: "bytes=0-7" }), params);
      assert.equal(response.status, 206);
      assert.equal(response.headers.get("Content-Type"), "application/pdf");
      assert.equal(response.headers.get("Content-Range"), "bytes 0-7/100");
      assert.equal(response.headers.get("Content-Length"), "8");
      assert.equal(response.headers.get("Cache-Control"), "private, no-store");
      assert.equal(response.headers.get("Vary"), "Cookie");
      assert.ok(response.headers.get("Content-Disposition").startsWith(download ? "attachment;" : "inline;"));
      assert.ok(decodeURIComponent(response.headers.get("Content-Disposition").split("filename*=UTF-8''")[1]).includes(paper.courseName));
      assert.equal(await response.text(), "%PDF-1.7");
    }
  });

  test(`${route.type}: failed metadata lookup returns 502 instead of throwing a 500`, async () => {
    const GET = loadRoute(routePath, { lookup: async () => { throw new Error("Network or JSON failure"); } });
    const response = await GET(request(`/library/${route.type}/${id}/file`), params);
    assert.equal(response.status, 502);
    assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  });

  test(`${route.type}: unavailable authentication returns 503 and never fetches protected files`, async () => {
    const GET = loadRoute(routePath, {
      auth: "unavailable",
      lookup: async () => { assert.fail("Must not fetch metadata without authentication"); },
    });
    const response = await GET(request(`/library/${route.type}/${id}/file`), params);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("Location"), null);
  });

  test(`${route.type}: invalid IDs and missing papers return 404; signed-out users go to login`, async () => {
    const GET = loadRoute(routePath, { lookup: async () => null });
    assert.equal((await GET(request("/"), { params: Promise.resolve({ [route.param]: "bad-id" }) })).status, 404);
    assert.equal((await GET(request("/"), params)).status, 404);
    const signedOut = loadRoute(routePath, { auth: "unauthenticated" });
    const response = await signedOut(request("/"), params);
    assert.equal(response.status, 303);
    assert.equal(new URL(response.headers.get("Location")).searchParams.get("next"), `/library/${route.type}/${id}`);
  });
}

test("backend notes and syllabus preserve percent signs and encoded filename punctuation", async () => {
  for (const type of ["notes", "syllabus"]) {
    const root = type === "notes" ? "Notes" : "Syllabus";
    const name = "100% #1 & C++ — हिन्दी 📚 (student's).pdf";
    const GET = loadRoute("resource", {
      fetch: async (url, options) => {
        assert.equal(new URL(url).pathname, "/api/v1/resources/library-file");
        assert.equal(new URL(url).searchParams.get("src"), `/${root}/${name}`);
        assert.equal(new URL(url).searchParams.get("download"), "1");
        assert.equal(options.headers.Cookie, "accessToken=test-token");
        return new Response("%PDF-1.7");
      },
    });
    const query = new URLSearchParams({ type, src: `/${root}/${name}`, download: "1" });
    const response = await GET(request(`/library/resource/file?${query}`));
    assert.equal(response.status, 200);
    assert.equal(decodeURIComponent(response.headers.get("Content-Disposition").split("filename*=UTF-8''")[1]), name);
    assert.equal(await response.text(), "%PDF-1.7");
  }
});

test("backend resource proxy rejects traversal and never double-decodes paths", async () => {
  const reads = [];
  const GET = loadRoute("resource", {
    fetch: async (url) => {
      reads.push(new URL(url).searchParams.get("src"));
      return new Response(null, { status: 404 });
    },
  });
  for (const src of ["/Notes/../secret.pdf", "/Notes/./secret.pdf", "/Notes/..\\secret.pdf", "/Syllabus/secret.pdf", "/Notes/%2e%2e/secret.pdf"]) {
    const query = new URLSearchParams({ type: "notes", src });
    assert.equal((await GET(request(`/library/resource/file?${query}`))).status, 404);
  }
  assert.deepEqual(reads, ["/Notes/%2e%2e/secret.pdf"]);
});

test("backend PDFs are streamed only after authentication with private response headers and ranges", async () => {
  let reads = 0;
  const fetchFile = async (url, options) => {
    reads++;
    assert.equal(new URL(url).searchParams.get("src"), "/Notes/100% & C++.pdf");
    assert.equal(options.headers.Range, "bytes=0-7");
    assert.equal(options.headers.Cookie, "accessToken=test-token");
    return new Response("%PDF-1.7", { status: 206, headers: { "Content-Length": "8", "Content-Range": "bytes 0-7/100" } });
  };
  const query = new URLSearchParams({ type: "notes", src: "/Notes/100% & C++.pdf" });
  for (const auth of ["unauthenticated", "unavailable"]) {
    const GET = loadRoute("resource", { auth, fetch: fetchFile });
    assert.equal((await GET(request(`/library/resource/file?${query}`))).status, auth === "unavailable" ? 503 : 303);
  }
  assert.equal(reads, 0);
  const GET = loadRoute("resource", { fetch: fetchFile });
  const response = await GET(request(`/library/resource/file?${query}`, { Range: "bytes=0-7" }));
  assert.equal(response.status, 206);
  assert.equal(response.headers.get("Content-Range"), "bytes 0-7/100");
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.equal(response.headers.get("Vary"), "Cookie");
  assert.equal(response.headers.get("Content-Length"), "8");
  assert.equal(await response.text(), "%PDF-1.7");
});

test("backend missing files, unsatisfiable ranges and storage outages preserve safe failures", async () => {
  const query = new URLSearchParams({ type: "syllabus", src: "/Syllabus/file.pdf" });
  for (const status of [404, 416, 429, 503]) {
    const GET = loadRoute("resource", { fetch: async () => new Response(null, { status }) });
    assert.equal((await GET(request(`/library/resource/file?${query}`))).status, status);
  }
  const offline = loadRoute("resource", { fetch: async () => { throw new Error("Offline"); } });
  assert.equal((await offline(request(`/library/resource/file?${query}`))).status, 503);
  const expired = loadRoute("resource", { fetch: async () => new Response(null, { status: 401 }) });
  assert.equal((await expired(request(`/library/resource/file?${query}`))).status, 303);
});
