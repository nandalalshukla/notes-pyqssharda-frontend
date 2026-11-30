/** Keep HTTP headers ASCII-safe while preserving Unicode download names. */
export function contentDisposition(filename: string, download: boolean): string {
  // Filenames can come from resource metadata or disk. Strip characters that
  // could escape the quoted fallback or make the header invalid.
  const safeName = filename.toWellFormed().replace(/[\u0000-\u001f\u007f"\\]/g, "_");
  const fallback = safeName.replace(/[^\u0020-\u007e]/g, "_");
  const encoded = encodeURIComponent(safeName).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return `${download ? "attachment" : "inline"}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}
