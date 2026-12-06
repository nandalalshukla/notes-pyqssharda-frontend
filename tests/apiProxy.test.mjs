import assert from "node:assert/strict";
import http from "node:http";
import { once } from "node:events";
import { gzipSync } from "node:zlib";
import test from "node:test";
import { proxyBackendRequest } from "../lib/server/apiProxy.ts";

async function backend(t, handler) {
  const oldOrigin = process.env.BACKEND_ORIGIN;
  const oldMode = process.env.NODE_ENV;
  const server = http.createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  process.env.NODE_ENV = "test";
  process.env.BACKEND_ORIGIN = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    if (oldOrigin === undefined) delete process.env.BACKEND_ORIGIN;
    else process.env.BACKEND_ORIGIN = oldOrigin;
    if (oldMode === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = oldMode;
    server.closeAllConnections();
    await new Promise((done) => server.close(done));
  });
  return new URL(process.env.BACKEND_ORIGIN);
}

test("proxy forwards JSON, auth cookies and origin using the backend Host and preserves separate Set-Cookie headers", async (t) => {
  let observed;
  const origin = await backend(t, async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    observed = { url: req.url, headers: req.headers, body: Buffer.concat(chunks).toString(), method: req.method };
    res.writeHead(200, {
      "Content-Type": "application/json",
      "Set-Cookie": [
        "accessToken=new; HttpOnly; Secure; SameSite=Lax; Path=/; Expires=Wed, 09 Dec 2026 00:00:00 GMT",
        "refreshToken=keep; HttpOnly; Secure; SameSite=Lax; Path=/",
      ],
    });
    res.end('{"success":true}');
  });
  const response = await proxyBackendRequest(new Request("https://www.sharda.social/api/proxy/auth/login?next=%2Flibrary", {
    method: "POST",
    headers: {
      Host: "www.sharda.social", Origin: "https://www.sharda.social", "Content-Type": "application/json",
      Cookie: "accessToken=old; refreshToken=keep", Authorization: "Bearer mobile-token",
      Connection: "x-connection-only", "x-connection-only": "remove-me",
    },
    body: '{"email":"student@sharda.ac.in"}',
  }));
  assert.equal(response.status, 200);
  assert.equal(await response.text(), '{"success":true}');
  assert.equal(observed.url, "/api/v1/auth/login?next=%2Flibrary");
  assert.equal(observed.method, "POST");
  assert.equal(observed.headers.host, origin.host);
  assert.equal(observed.headers.origin, "https://www.sharda.social");
  assert.equal(observed.headers.cookie, "accessToken=old; refreshToken=keep");
  assert.equal(observed.headers.authorization, "Bearer mobile-token");
  assert.equal(observed.headers["x-connection-only"], undefined);
  assert.equal(observed.body, '{"email":"student@sharda.ac.in"}');
  assert.equal(response.headers.getSetCookie().length, 2);
  assert.ok(response.headers.getSetCookie()[0].includes("Expires=Wed, 09 Dec"));
  assert.equal(response.headers.get("cache-control"), "private, no-store");
});

test("proxy preserves backend 401/403 JSON and logout cookies without following redirects", async (t) => {
  let downstreamCalls = 0;
  await backend(t, (req, res) => {
    downstreamCalls++;
    if (req.url.endsWith("redirect")) {
      res.writeHead(307, { Location: "https://unrelated.example/never-fetch" });
      res.end(); return;
    }
    const status = req.url.endsWith("forbidden") ? 403 : 401;
    res.writeHead(status, { "Content-Type": "application/json", "Set-Cookie": "accessToken=; Max-Age=0; HttpOnly; Secure; Path=/" });
    res.end(JSON.stringify({ success: false, message: status === 401 ? "Unauthorized" : "Forbidden" }));
  });
  for (const [path, status] of [["auth/me", 401], ["forbidden", 403], ["redirect", 307]]) {
    const response = await proxyBackendRequest(new Request(`https://www.sharda.social/api/proxy/${path}`));
    assert.equal(response.status, status);
    if (status !== 307) {
      assert.equal((await response.json()).success, false);
      assert.match(response.headers.getSetCookie()[0], /Max-Age=0/);
    }
  }
  assert.equal(downstreamCalls, 3);
});

test("proxy forwards multipart uploads without parsing or replacing the boundary", async (t) => {
  let contents, contentType;
  await backend(t, async (req, res) => {
    contentType = req.headers["content-type"];
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    contents = Buffer.concat(chunks).toString();
    res.end("uploaded");
  });
  const data = new FormData();
  data.set("title", "Unit 1");
  data.set("file", new Blob(["%PDF-1.7"], { type: "application/pdf" }), "notes.pdf");
  const response = await proxyBackendRequest(new Request("https://www.sharda.social/api/proxy/notes", { method: "POST", body: data }));
  assert.equal(await response.text(), "uploaded");
  assert.match(contentType, /^multipart\/form-data; boundary=/);
  assert.ok(contents.includes(contentType.split("boundary=")[1]));
  assert.ok(contents.includes('filename="notes.pdf"'));
  assert.ok(contents.includes("%PDF-1.7"));
});

test("proxy delivers notification events before the upstream stream closes", { timeout: 5000 }, async (t) => {
  await backend(t, (_req, res) => {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
    res.write("event: ready\ndata: {}\n\n");
    // Keep the upstream open: a buffering proxy would never return an event.
  });
  const response = await proxyBackendRequest(new Request("https://www.sharda.social/api/proxy/social/notifications/stream"));
  assert.equal(response.headers.get("content-type"), "text/event-stream");
  const reader = response.body.getReader();
  const event = await reader.read();
  assert.equal(new TextDecoder().decode(event.value), "event: ready\ndata: {}\n\n");
  await reader.cancel();
});

test("proxy preserves partial responses, HEAD, and decoded upstream bodies", async (t) => {
  await backend(t, (req, res) => {
    if (req.url.endsWith("compressed")) {
      const data = gzipSync('{"success":true}');
      res.writeHead(200, { "Content-Type": "application/json", "Content-Encoding": "gzip", "Content-Length": data.length });
      res.end(data); return;
    }
    assert.equal(req.headers.range, "bytes=1-4");
    res.writeHead(206, { "Content-Range": "bytes 1-4/10", "Accept-Ranges": "bytes", "Content-Length": "4" });
    res.end(req.method === "HEAD" ? undefined : "2345");
  });
  for (const method of ["GET", "HEAD"]) {
    const response = await proxyBackendRequest(new Request("https://www.sharda.social/api/proxy/resources/library-file", { method, headers: { Range: "bytes=1-4" } }));
    assert.equal(response.status, 206);
    assert.equal(response.headers.get("content-range"), "bytes 1-4/10");
    assert.equal(await response.text(), method === "HEAD" ? "" : "2345");
  }
  const compressed = await proxyBackendRequest(new Request("https://www.sharda.social/api/proxy/compressed"));
  assert.equal(compressed.headers.get("content-encoding"), null);
  assert.equal(compressed.headers.get("content-length"), null);
  assert.equal((await compressed.json()).success, true);
});

test("proxy rejects unconfigured production backends and ambiguous paths without contacting another host", async (t) => {
  let calls = 0;
  await backend(t, (_req, res) => { calls++; res.end(); });
  for (const path of ["%2F%2Fevil.example/auth", "%2e%2e%2fsecret", "%5csecret", "%ZZ"]) {
    const response = await proxyBackendRequest(new Request(`https://www.sharda.social/api/proxy/${path}`));
    assert.equal(response.status, 400);
  }
  process.env.NODE_ENV = "production";
  for (const origin of ["", "http://127.0.0.1:5000", "https://127.0.0.1", "https://localhost", "https://user:secret@backend.example", "https://backend.example/api/v1"]) {
    process.env.BACKEND_ORIGIN = origin;
    const response = await proxyBackendRequest(new Request("https://www.sharda.social/api/proxy/auth/me"));
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, "BACKEND_NOT_CONFIGURED");
  }
  assert.equal(calls, 0);
});
