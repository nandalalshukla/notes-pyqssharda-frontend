import { readdir, stat } from "node:fs/promises";
import { resolve, relative, sep } from "node:path";

const root = resolve(".open-next/assets");
const limit = 25 * 1024 * 1024;
const files = [];
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if (entry.isFile()) files.push({ path: relative(root, full).split(sep).join("/"), size: (await stat(full)).size });
    else throw new Error(`Unexpected asset: ${full}`);
  }
}
await walk(root);
const errors = [];
for (const file of files) {
  if (file.size > limit) errors.push(`${file.path}: exceeds 25 MiB (${file.size} bytes)`);
  if (/^(?:private-resources|Notes|Syllabus|audio)(?:\/|$)/i.test(file.path) || /(?:^|\/)\.env(?:\.|$)/.test(file.path)) {
    errors.push(`${file.path}: private content, audio or environment file in public assets`);
  }
}
if (files.length > 20000) errors.push(`Free plan asset count exceeded: ${files.length} > 20,000`);
const largest = [...files].sort((a, b) => b.size - a.size)[0];
console.log(JSON.stringify({
  assets: files.length,
  totalMiB: +(files.reduce((sum, file) => sum + file.size, 0) / 1024 ** 2).toFixed(2),
  largest,
  perFileLimitBytes: limit,
  errors,
}, null, 2));
if (errors.length) process.exitCode = 1;
