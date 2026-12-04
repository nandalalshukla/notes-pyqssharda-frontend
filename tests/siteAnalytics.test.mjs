import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";
import ts from "typescript";

const asDefault = (value) => ({ __esModule: true, default: value });
const settle = () => new Promise((resolve) => setImmediate(resolve));

function load(filename, dependencies, globals) {
  const { outputText } = ts.transpileModule(readFileSync(new URL(`../${filename}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  });
  const exports = {};
  runInNewContext(outputText, {
    exports, ...globals,
    require(name) {
      assert.ok(Object.hasOwn(dependencies, name), `Unexpected dependency ${name}`);
      return dependencies[name];
    },
  });
  return exports.default;
}

function browser() {
  const listeners = new Map(), timers = new Map(), storage = new Map();
  let timerId = 0;
  const document = {
    visibilityState: "visible",
    addEventListener: (name, listener) => listeners.set(name, listener),
    removeEventListener: (name, listener) => { if (listeners.get(name) === listener) listeners.delete(name); },
  };
  const window = {
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
    setInterval: (fn, delay) => { timers.set(++timerId, { fn, delay }); return timerId; },
    clearInterval: (id) => timers.delete(id),
  };
  return { window, document, listeners, timers, storage };
}

test("presence switches between guest and authenticated endpoints while preserving browser and page-view IDs", async () => {
  const b = browser();
  const calls = [], metrics = [];
  let user = null, effect, dependencies;
  const Heartbeat = load("components/analytics/SiteAnalyticsHeartbeat.tsx", {
    react: { useEffect: (run, deps) => { effect = run; dependencies = deps; } },
    "next/navigation": { usePathname: () => "/library" },
    "@/stores/user/authStore": asDefault((selector) => selector({ user })),
    "@/lib/api/axios": asDefault({ post: async (url, body) => {
      calls.push({ url, body }); return { data: { data: { onlineNow: 3, totalPageViews: 100 } } };
    } }),
    "@/lib/siteMetrics": { publishSiteMetrics: (value) => metrics.push(value) },
  }, { ...b, crypto: { randomUUID }, AbortController });

  Heartbeat();
  let cleanup = effect();
  await settle();
  assert.equal(calls[0].url, "/social/analytics/pulse");
  assert.equal(metrics[0].onlineNow, 3);
  assert.equal([...b.timers.values()][0].delay, 45_000);
  cleanup();

  user = { _id: "student" };
  Heartbeat();
  assert.equal(dependencies[1], "student");
  cleanup = effect();
  await settle();
  assert.equal(calls[1].url, "/social/analytics/pulse/authenticated");
  assert.equal(calls[1].body.browserId, calls[0].body.browserId);
  assert.equal(calls[1].body.pageViewId, calls[0].body.pageViewId);
  cleanup();

  user = null;
  Heartbeat();
  assert.equal(dependencies[1], undefined);
  cleanup = effect();
  await settle();
  assert.equal(calls[2].url, "/social/analytics/pulse");
  cleanup();
  assert.equal(b.timers.size, 0);
  assert.equal(b.listeners.size, 0);
});

test("admin list polls while visible, clears emails on errors, and cancels pending work on exit", async () => {
  const b = browser();
  const values = [1, 0, null, true, null];
  let hook = 0, effect, failure = false, signal, calls = 0;
  const result = {
    users: [{ _id: "student", email: "student@sharda.ac.in" }],
    pagination: { page: 1, limit: 50, total: 1, totalPages: 1, hasMore: false },
    asOf: new Date().toISOString(),
  };
  const noop = () => null;
  const Panel = load("components/dashboards/admin/OnlineUsersPanel.tsx", {
    react: {
      useState: () => { const index = hook++; return [values[index], (next) => { values[index] = next; }]; },
      useEffect: (run) => { effect = run; },
    },
    "react/jsx-runtime": { jsx: noop, jsxs: noop },
    "lucide-react": { Activity: noop },
    "@/components/dashboards/SectionCard": { SectionCard: noop },
    "@/components/ui": { Badge: noop, Button: noop, DataTable: noop },
    "@/lib/api/admin/admin.api": { getOnlineUsers: async (page, requestSignal) => {
      calls++; signal = requestSignal; assert.equal(page, 1);
      if (failure) throw new Error("Forbidden");
      return result;
    } },
  }, { ...b, AbortController });
  Panel();
  const cleanup = effect();
  await settle();
  assert.equal(values[2], result);
  const timer = [...b.timers.values()][0];
  assert.equal(timer.delay, 15_000);
  b.document.visibilityState = "hidden";
  await timer.fn();
  assert.equal(calls, 1);

  b.document.visibilityState = "visible";
  failure = true;
  b.listeners.get("visibilitychange")();
  await settle();
  assert.equal(calls, 2);
  assert.equal(values[2], null);
  assert.match(values[4], /Could not load/);
  cleanup();
  assert.equal(signal.aborted, true);
  assert.equal(b.timers.size, 0);
  assert.equal(b.listeners.size, 0);
});
