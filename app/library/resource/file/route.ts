import { NextRequest } from "next/server";
import { getServerAuthCookies, getServerAuthStatus } from "@/lib/server/auth";
import { contentDisposition } from "@/lib/server/contentDisposition";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const type = request.nextUrl.searchParams.get("type");
  const src = request.nextUrl.searchParams.get("src");
  const sourcePrefix = type === "notes" ? "/Notes/" : type === "syllabus" ? "/Syllabus/" : null;
  if (
    !sourcePrefix ||
    !src?.startsWith(sourcePrefix) ||
    src.includes("\\") ||
    !src.toLowerCase().endsWith(".pdf")
  ) {
    return new Response("Resource not found", { status: 404 });
  }

  const authStatus = await getServerAuthStatus();
  if (authStatus === "unavailable") {
    return new Response("Authentication service is temporarily unavailable", {
      status: 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  if (authStatus !== "authenticated") {
    const returnTo = `/library/resource?type=${type}&src=${encodeURIComponent(src)}`;
    const loginUrl = new URL(`/auth/login?next=${encodeURIComponent(returnTo)}`, request.url);
    return Response.redirect(loginUrl, 303);
  }

  const segments = src.slice(sourcePrefix.length).split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) {
    return new Response("Resource not found", { status: 404 });
  }

  const { accessToken } = await getServerAuthCookies();
  const origin = (process.env.BACKEND_ORIGIN || "http://localhost:5000").replace(/\/$/, "");
  const query = new URLSearchParams({ type: type!, src });
  if (request.nextUrl.searchParams.get("download") === "1") query.set("download", "1");
  let upstream: Response;
  try {
    const range = request.headers.get("range");
    upstream = await fetch(`${origin}/api/v1/resources/library-file?${query}`, {
      headers: {
        Cookie: `accessToken=${encodeURIComponent(accessToken || "")}`,
        ...(range ? { Range: range } : {}),
      },
      cache: "no-store",
      signal: request.signal,
    });
  } catch {
    return new Response("Resource unavailable", {
      status: 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  if (upstream.status === 401 || upstream.status === 403) {
    const returnTo = `/library/resource?type=${type}&src=${encodeURIComponent(src)}`;
    return Response.redirect(new URL(`/auth/login?next=${encodeURIComponent(returnTo)}`, request.url), 303);
  }
  const wantsDownload = request.nextUrl.searchParams.get("download") === "1";
  const headers = new Headers({
    "Content-Type": "application/pdf",
    "Content-Disposition": contentDisposition(segments.at(-1)!, wantsDownload),
    "Cache-Control": "private, no-store",
    Vary: "Cookie",
    "X-Content-Type-Options": "nosniff",
  });
  for (const name of ["content-length", "content-range", "accept-ranges"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (!upstream.ok) {
    headers.delete("content-length");
    headers.set("Content-Type", "text/plain");
    return new Response("Resource unavailable", {
      status: [404, 416, 429, 503].includes(upstream.status) ? upstream.status : 502,
      headers,
    });
  }
  return new Response(upstream.body, {
    status: upstream.status === 206 ? 206 : 200,
    headers,
  });
}
