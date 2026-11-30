import assert from "node:assert/strict";
import test from "node:test";
import { contentDisposition } from "../lib/server/contentDisposition.ts";

test("the affected paper's Unicode title works for inline viewing and downloading", () => {
  const filename = "CSC 401 INTRODUCTION TO IOT AND IT\u2019S SECURITY 2025-26.pdf";
  // Reproduce the exception that caused this paper's file route to return 500.
  assert.throws(() => new Headers({ "Content-Disposition": `inline; filename="${filename}"` }), TypeError);

  for (const download of [false, true]) {
    const header = contentDisposition(filename, download);
    const response = new Response("%PDF-1.7", { headers: { "Content-Disposition": header } });
    assert.equal(response.status, 200);
    assert.ok(header.startsWith(`${download ? "attachment" : "inline"}; filename="CSC 401 INTRODUCTION TO IOT AND IT_S SECURITY 2025-26.pdf";`));
    assert.equal(decodeURIComponent(header.split("filename*=UTF-8''")[1]), filename);
  }
});

test("Unicode, punctuation and header control characters produce safe filenames", () => {
  const filename = "\u8ba1\u7b97 Notes (student's)*\r\n\"\\.pdf";
  const header = contentDisposition(filename, true);
  assert.doesNotThrow(() => new Headers({ "Content-Disposition": header }));
  assert.match(header, /^[\x20-\x7e]+$/);
  const encoded = header.split("filename*=UTF-8''")[1];
  assert.ok(encoded.includes("%28student%27s%29%2A"));
  assert.equal(decodeURIComponent(encoded), "\u8ba1\u7b97 Notes (student's)*____.pdf");
});

test("a filename truncated inside an emoji does not throw during encoding", () => {
  const filename = `${"A".repeat(119)}\u{1f4da}`.slice(0, 120) + ".pdf";
  assert.doesNotThrow(() => new Headers({ "Content-Disposition": contentDisposition(filename, false) }));
});

test("all ASCII punctuation and control characters can be served safely", () => {
  for (let code = 0; code <= 127; code++) {
    const header = contentDisposition(`Notes ${String.fromCharCode(code)}.pdf`, false);
    assert.match(header, /^[\x20-\x7e]+$/);
    assert.doesNotThrow(() => new Response("%PDF", { headers: { "Content-Disposition": header } }), `character ${code}`);
  }
});

test("smart punctuation, scripts, emoji and malformed Unicode retain valid encoded names", () => {
  const titles = [
    "‘Quotes’ “double quotes” – en dash — em dash … ellipsis",
    "Café naïve résumé © ® ™ § ± × ÷ ≤ ≥ ∑ ∫ α β",
    "हिन्दी 中文 العربية 日本語 한글",
    "📚 🧑🏽‍💻 📝",
    "100% #1 & C++ (A;B), [notes] = ! $ + @ ` ~ {x}",
    "\ud800 unpaired high surrogate \udfff",
    "line\u2028paragraph\u2029nonbreaking\u00a0space",
  ];
  for (const title of titles) {
    const filename = `${title}.pdf`;
    const header = contentDisposition(filename, true);
    assert.match(header, /^[\x20-\x7e]+$/);
    assert.doesNotThrow(() => new Response("%PDF", { headers: { "Content-Disposition": header } }));
    assert.equal(decodeURIComponent(header.split("filename*=UTF-8''")[1]), filename.toWellFormed());
  }
});
