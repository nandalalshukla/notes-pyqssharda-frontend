const HOP_HEADERS = [
  "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
  "te", "trailer", "transfer-encoding", "upgrade",
];

function removeHopHeaders(headers: Headers) {
  for (const name of (headers.get("connection") || "").split(",")) {
    if (name.trim()) headers.delete(name.trim());
  }
  for (const name of HOP_HEADERS) headers.delete(name);
}

function proxyError(status: number, code: string, message: string) {
  return Response.json({ success: false, code, message }, {
    status, headers: { "Cache-Control": "private, no-store" },
  });
}

export async function proxyBackendRequest(request: Request): Promise<Response> {
  const incoming = new URL(request.url);
  const prefix = "/api/proxy/";
  if (!incoming.pathname.startsWith(prefix)) return proxyError(404, "NOT_FOUND", "API route not found.");
  const suffix = incoming.pathname.slice(prefix.length);
  // The upstream is fixed by server configuration, never by a client URL.
  try {
    if (!suffix || suffix.split("/").some((part) => {
      const decoded = decodeURIComponent(part);
      return decoded === "." || decoded === ".." || /[\\/\u0000-\u001f\u007f]/.test(decoded);
    })) return proxyError(400, "INVALID_API_PATH", "Invalid API path.");
  } catch {
    return proxyError(400, "INVALID_API_PATH", "Invalid API path.");
  }

  let target: URL;
  try {
    const origin = process.env.BACKEND_ORIGIN || (process.env.NODE_ENV === "production" ? "" : "http://localhost:5000");
    target = new URL(origin);
    const production = process.env.NODE_ENV === "production";
    const localOrIp = target.hostname === "localhost" || target.hostname.endsWith(".localhost") || /^\d+(?:\.\d+){3}$/.test(target.hostname) || target.hostname.includes(":");
    if (!/^https?:$/.test(target.protocol) || target.username || target.password ||
        target.pathname !== "/" || target.search || target.hash ||
        (production && (target.protocol !== "https:" || localOrIp))) throw new Error("Invalid backend origin");
  } catch {
    return proxyError(503, "BACKEND_NOT_CONFIGURED", "Set BACKEND_ORIGIN to the HTTPS backend hostname in the Worker's runtime variables.");
  }
  target.pathname = `/api/v1/${suffix}`;
  target.search = incoming.search;

  const headers = new Headers(request.headers);
  removeHopHeaders(headers);
  // Derive Host/SNI from the backend URL instead of forwarding www.sharda.social.
  headers.delete("host");
  headers.delete("content-length");
  headers.set("accept-encoding", "identity");
  const init: RequestInit & { duplex?: "half" } = {
    method: request.method, headers, redirect: "manual", cache: "no-store", signal: request.signal,
  };
  if (request.method !== "GET" && request.method !== "HEAD" && request.body) {
    init.body = request.body;
    init.duplex = "half";
  }

  let upstream: Response;
  try {
    upstream = await fetch(target, init);
  } catch {
    return proxyError(502, "BACKEND_UNAVAILABLE", "The API backend is temporarily unavailable. Please try again.");
  }
  const responseHeaders = new Headers(upstream.headers);
  removeHopHeaders(responseHeaders);
  responseHeaders.delete("content-encoding");
  responseHeaders.delete("content-length");
  responseHeaders.set("Cache-Control", "private, no-store");
  responseHeaders.set("X-Robots-Tag", "noindex, nofollow");
  // Keep cookies independent, including Expires attributes containing commas.
  responseHeaders.delete("set-cookie");
  for (const cookie of upstream.headers.getSetCookie()) responseHeaders.append("set-cookie", cookie);
  return new Response(request.method === "HEAD" ? null : upstream.body, {
    status: upstream.status, statusText: upstream.statusText, headers: responseHeaders,
  });
}
