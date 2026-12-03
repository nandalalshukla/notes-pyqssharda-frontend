import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";
import axios from "axios";
import ts from "typescript";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { safeAuthReturnTo } from "../lib/authRedirect.ts";
import { normalizeAuthUser } from "../lib/authUser.ts";

const user = { _id: "student", username: "student", role: "user", isEmailVerified: true };
const asDefault = (value) => ({ __esModule: true, default: value });
const jsxRuntime = { jsx: (type, props) => ({ type, props }) };

// Exercise the actual store, Axios interceptors and server page with injected
// boundaries. No live credentials, browser or backend is involved.
function loadModule(filename, dependencies, globals = {}) {
  const source = readFileSync(new URL(`../${filename}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });
  const exports = {};
  runInNewContext(outputText, {
    exports, URL, console, ...globals,
    require(specifier) {
      if (specifier === "react/jsx-runtime") return jsxRuntime;
      assert.ok(Object.hasOwn(dependencies, specifier), `Unexpected dependency: ${specifier}`);
      return dependencies[specifier];
    },
  });
  return exports;
}

function rejectWith(config, status) {
  throw new axios.AxiosError("Request rejected", "ERR_BAD_REQUEST", config, undefined, {
    status, statusText: String(status), headers: {}, config, data: {},
  });
}

function harness({ signedIn = true, pathname = "/library/dashboard", refreshStatus = 403, retryStatus = 200, savedSession } = {}) {
  const data = new Map();
  if (savedSession) data.set("auth-storage", JSON.stringify({ state: savedSession, version: 0 }));
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
  const redirects = [];
  const notifications = [];
  const calls = [];
  const window = { location: { pathname, search: "?tab=uploads", hash: "#papers", replace: (url) => redirects.push(url) } };
  const globals = { window, localStorage: storage };
  let api;
  const { default: store } = loadModule("stores/user/authStore.ts", {
    zustand: { create },
    "zustand/middleware": {
      persist: (creator, options) => persist(creator, { ...options, storage: createJSONStorage(() => storage) }),
    },
    "@/lib/api/user/auth.api": {
      getMe: () => api.get("/auth/me"),
      login: (body) => api.post("/auth/login", body),
      logout: () => api.post("/auth/logout"),
      logoutAll: () => api.post("/auth/logout-all"),
    },
    "@/lib/authUser": { normalizeAuthUser },
  }, globals);
  if (signedIn) store.setState({ user, isAuthenticated: true, authInitialized: true, lastLoginTime: 123 });
  const authRedirect = loadModule("lib/authRedirect.ts", {}, globals);
  ({ default: api } = loadModule("lib/api/axios.ts", {
    axios: asDefault(axios),
    "react-hot-toast": asDefault({ error: (message) => notifications.push(message) }),
    "@/lib/authRedirect": authRedirect,
    "@/stores/user/authStore": asDefault(store),
  }, globals));
  api.defaults.adapter = async (config) => {
    calls.push(config.url);
    if (config.url === "/auth/refresh-token") {
      if (refreshStatus === "network") throw new axios.AxiosError("Offline", "ERR_NETWORK", config);
      if (refreshStatus !== 200) return rejectWith(config, refreshStatus);
    } else if (config.url === "/auth/login") {
      return { status: 200, data: { data: { user } }, headers: {}, config };
    } else if (config._retry) {
      if (retryStatus !== 200) return rejectWith(config, retryStatus);
    } else {
      return rejectWith(config, 401);
    }
    return { status: 200, data: { data: { user } }, headers: {}, config };
  };
  return { api, store, storage, redirects, notifications, calls };
}

test("concurrent expired requests clear live and persisted auth and redirect only once", async () => {
  const h = harness();
  const results = await Promise.allSettled([h.api.get("/pyqs/my-pyqs"), h.api.get("/notes/my-notes"), h.api.get("/syllabus/my-syllabus")]);
  assert.ok(results.every(({ status }) => status === "rejected"));
  assert.equal(h.calls.filter((url) => url === "/auth/refresh-token").length, 1);
  assert.equal(h.notifications.length, 1);
  assert.equal(h.redirects.length, 1);
  assert.equal(h.redirects[0], "/auth/login?next=%2Flibrary%2Fdashboard%3Ftab%3Duploads%23papers");
  const state = h.store.getState();
  assert.equal(state.user, null);
  assert.equal(state.isAuthenticated, false);
  assert.equal(state.authLoading, false);
  assert.equal(state.authInitialized, true);
  assert.equal(state.lastLoginTime, null);
  const saved = JSON.parse(h.storage.getItem("auth-storage")).state;
  assert.equal(saved.user, null);
  assert.equal(saved.isAuthenticated, false);
  // Further failures in the same session do not restart refresh or redirect.
  await assert.rejects(h.api.get("/auth/me"));
  assert.equal(h.calls.filter((url) => url === "/auth/refresh-token").length, 1);
  assert.equal(h.redirects.length, 1);
});

test("a valid refresh retries concurrent requests once and keeps the session", async () => {
  const h = harness({ refreshStatus: 200 });
  const responses = await Promise.all([h.api.get("/pyqs/my-pyqs"), h.api.get("/notes/my-notes")]);
  assert.ok(responses.every(({ status }) => status === 200));
  assert.equal(h.calls.filter((url) => url === "/auth/refresh-token").length, 1);
  assert.equal(h.store.getState().isAuthenticated, true);
  assert.equal(h.redirects.length, 0);
  assert.equal(h.notifications.length, 0);
});

test("a rejected retried access token ends the session without refreshing again", async () => {
  const h = harness({ refreshStatus: 200, retryStatus: 401 });
  await assert.rejects(h.api.get("/pyqs/my-pyqs"));
  assert.equal(h.calls.filter((url) => url === "/auth/refresh-token").length, 1);
  assert.equal(h.store.getState().isAuthenticated, false);
  assert.equal(h.redirects.length, 1);
});

test("refresh outages preserve the session and never force a login redirect", async () => {
  for (const refreshStatus of [503, "network"]) {
    const h = harness({ refreshStatus });
    await h.store.getState().fetchMe();
    assert.equal(h.store.getState().isAuthenticated, true);
    assert.equal(h.redirects.length, 0);
    assert.equal(h.notifications.length, 0);
  }
});

test("an expired session already on login clears auth without reloading login", async () => {
  const h = harness({ pathname: "/auth/login" });
  await h.store.getState().fetchMe();
  assert.equal(h.store.getState().isAuthenticated, false);
  assert.equal(h.notifications.length, 1);
  assert.equal(h.redirects.length, 0);
});

test("an anonymous auth check does not refresh or redirect", async () => {
  const h = harness({ signedIn: false });
  await h.store.getState().fetchMe();
  assert.deepEqual(h.calls, ["/auth/me"]);
  assert.equal(h.store.getState().isAuthenticated, false);
  assert.equal(h.redirects.length, 0);
});

test("successful sign-in resets expiration handling for a later session", async () => {
  const h = harness();
  await assert.rejects(h.api.get("/pyqs/my-pyqs"));
  await h.store.getState().login({ email: "student@ug.sharda.ac.in", password: "test" });
  assert.equal(h.store.getState().isAuthenticated, true);
  await assert.rejects(h.api.get("/notes/my-notes"));
  assert.equal(h.notifications.length, 2);
  assert.equal(h.redirects.length, 2);
});

test("invalid login credentials and resource permissions never trigger refresh or session expiry", async () => {
  for (const [url, status] of [["/auth/login", 401], ["/admin/users", 403]]) {
    const h = harness();
    h.api.defaults.adapter = async (config) => rejectWith(config, status);
    await assert.rejects(h.api.post(url, {}));
    assert.equal(h.store.getState().isAuthenticated, true);
    assert.equal(h.redirects.length, 0);
  }
});

test("server-rejected login renders the form instead of a client guard redirecting back", async () => {
  const LoginForm = () => null;
  const ServerAuthProvider = () => null;
  const redirects = [];
  const { default: LoginPage } = loadModule("app/auth/login/page.tsx", {
    "@/components/forms/loginForm": asDefault(LoginForm),
    "@/components/ServerAuthProvider": { ServerAuthProvider },
    "@/lib/server/auth": { getServerAuthStatus: async () => "unauthenticated", safeReturnTo: safeAuthReturnTo },
    "next/navigation": { redirect: (url) => redirects.push(url) },
  });
  const page = await LoginPage({ searchParams: Promise.resolve({ next: "/library/dashboard" }) });
  assert.equal(redirects.length, 0);
  assert.equal(page.type, ServerAuthProvider);
  assert.equal(page.props.status, "unauthenticated");
  assert.equal(page.props.user, null);
  assert.equal(page.props.children.type, LoginForm);
  assert.equal(page.props.children.props.nextPath, "/library/dashboard");
});

test("server auth hydration clears the stale client session on login", () => {
  const h = harness();
  const effects = [];
  const { ServerAuthProvider } = loadModule("components/ServerAuthProvider.tsx", {
    react: {
      createContext: () => ({ Provider: () => null }),
      useContext: () => null,
      useEffect: (callback) => effects.push(callback),
      useMemo: (callback) => callback(),
    },
    "@/stores/user/authStore": asDefault(h.store),
    "@/lib/authUser": { normalizeAuthUser },
  });
  ServerAuthProvider({ children: null, user: null, status: "unauthenticated" });
  effects.forEach((effect) => effect());
  assert.equal(h.store.getState().isAuthenticated, false);
  assert.equal(h.store.getState().user, null);
  assert.equal(h.store.getState().lastLoginTime, null);
  assert.equal(JSON.parse(h.storage.getItem("auth-storage")).state.isAuthenticated, false);
});

test("login startup does not race the server decision with a browser refresh", async () => {
  const h = harness({ pathname: "/auth/login" });
  const effects = [];
  const storeHook = Object.assign(() => h.store.getState(), h.store);
  const { default: AuthProviders } = loadModule("app/providers.tsx", {
    react: {
      useEffect: (callback) => effects.push(callback),
      useSyncExternalStore: (_subscribe, getSnapshot) => getSnapshot(),
    },
    "@/stores/user/authStore": asDefault(storeHook),
  }, { window: { location: { pathname: "/auth/login" } } });
  AuthProviders();
  effects.forEach((effect) => effect());
  await Promise.resolve();
  assert.equal(h.calls.length, 0);
  assert.equal(h.redirects.length, 0);
});

test("auth startup renders on the server when browser storage is unavailable", () => {
  const storeHook = () => ({ fetchMe() {}, setAuthLoading() {}, setAuthInitialized() {} });
  const { default: AuthProviders } = loadModule("app/providers.tsx", {
    react: {
      useEffect: () => {},
      useSyncExternalStore: (_subscribe, _getSnapshot, getServerSnapshot) => getServerSnapshot(),
    },
    "@/stores/user/authStore": asDefault(storeHook),
  });
  assert.equal(AuthProviders(), null);
});

test("login redirects only a server-confirmed session and preserves outage errors", async () => {
  for (const status of ["authenticated", "unavailable"]) {
    const redirected = new Error("Redirected");
    let target;
    const { default: LoginPage } = loadModule("app/auth/login/page.tsx", {
      "@/components/forms/loginForm": asDefault(() => null),
      "@/components/ServerAuthProvider": { ServerAuthProvider: () => null },
      "@/lib/server/auth": { getServerAuthStatus: async () => status, safeReturnTo: safeAuthReturnTo },
      "next/navigation": { redirect: (url) => { target = url; throw redirected; } },
    });
    if (status === "authenticated") {
      await assert.rejects(LoginPage({ searchParams: Promise.resolve({ next: "/library/notes" }) }), (error) => error === redirected);
      assert.equal(target, "/library/notes");
    } else {
      await assert.rejects(LoginPage({ searchParams: Promise.resolve({}) }), /temporarily unavailable/);
      assert.equal(target, undefined);
    }
  }
});

test("auth return URLs cannot loop back into login or leave the site", () => {
  for (const value of ["/auth/login", "/auth/login/?next=/library", "/login", "/auth/refresh", "/auth/%6cogin", "/library/../auth/login", "//evil.example", "/\\evil.example", "https://evil.example"]) {
    assert.equal(safeAuthReturnTo(value), "/", value);
  }
  assert.equal(safeAuthReturnTo("/library/notes?q=C%2B%2B#papers"), "/library/notes?q=C%2B%2B#papers");
});

test("legacy saved sessions restore a canonical ID and retain store actions", () => {
  const h = harness({ signedIn: false, savedSession: {
    user: { id: "student", username: "student", role: "user", isEmailVerified: true }, isAuthenticated: true,
  } });
  assert.equal(h.store.getState().user._id, "student");
  assert.equal(h.store.getState().isAuthenticated, true);
  assert.equal(typeof h.store.getState().fetchMe, "function");
});

test("saved sessions without a user ID are treated as signed out", () => {
  const h = harness({ signedIn: false, savedSession: {
    user: { username: "student" }, isAuthenticated: true,
  } });
  assert.equal(h.store.getState().user, null);
  assert.equal(h.store.getState().isAuthenticated, false);
});

test("server auth hydration normalizes legacy IDs in the store, context and storage", () => {
  const h = harness({ signedIn: false });
  const effects = [];
  const { ServerAuthProvider } = loadModule("components/ServerAuthProvider.tsx", {
    react: {
      createContext: () => ({ Provider: () => null }), useContext: () => null,
      useEffect: (callback) => effects.push(callback), useMemo: (callback) => callback(),
    },
    "@/stores/user/authStore": asDefault(h.store),
    "@/lib/authUser": { normalizeAuthUser },
  });
  const page = ServerAuthProvider({ children: null, user: { id: "student", username: "student", isEmailVerified: true }, status: "authenticated" });
  effects.forEach((effect) => effect());
  assert.equal(page.props.value.user._id, "student");
  assert.equal(h.store.getState().user._id, "student");
  assert.equal(h.store.getState().isAuthenticated, true);
  assert.equal(JSON.parse(h.storage.getItem("auth-storage")).state.user._id, "student");
});

test("server auth lookup normalizes both legacy and canonical API responses", async () => {
  for (const payload of [{ id: "student", isEmailVerified: true }, { _id: "student", isEmailVerified: true }, { _id: "student", id: "student", isEmailVerified: true }, {}]) {
    const { getServerAuthUser } = loadModule("lib/server/auth.ts", {
      "next/headers": { cookies: async () => ({ get: () => ({ value: "test-token" }) }) },
      "@/lib/authRedirect": { safeAuthReturnTo },
      "@/lib/authUser": { normalizeAuthUser },
    }, {
      process: { env: {} }, AbortSignal,
      fetch: async () => ({ ok: true, json: async () => ({ data: { user: payload } }) }),
    });
    const result = await getServerAuthUser();
    assert.equal(result.status, payload.id || payload._id ? "authenticated" : "unauthenticated");
    assert.equal(result.user?._id, payload.id || payload._id);
  }
});

test("self-follow is rejected before network requests, optimistic changes or feed errors", async () => {
  const h = harness();
  const calls = [];
  const { useSocialStore } = loadModule("stores/social/social.store.ts", {
    zustand: { create },
    "@/lib/api/social/social.api": {
      toggleFollow: async (id) => {
        calls.push(id);
        return { data: { following: true } };
      },
    },
    "@/lib/utils/errorHandler": { getErrorMessage: (error) => error.message },
    "@/stores/user/authStore": asDefault(h.store),
  });
  const before = useSocialStore.getState();
  await assert.rejects(before.toggleUserFollow("student"), /follow yourself/);
  assert.equal(calls.length, 0);
  assert.equal(useSocialStore.getState(), before);
  await before.toggleUserFollow("other-student");
  assert.deepEqual(calls, ["other-student"]);
  assert.equal(useSocialStore.getState().error, null);
});

test("unverified or missing verification status cannot restore a persisted session", () => {
  for (const isEmailVerified of [false, undefined, null, "true", 1]) {
    const h = harness({ signedIn: false, savedSession: {
      user: { ...user, isEmailVerified }, isAuthenticated: true,
    } });
    assert.equal(h.store.getState().user, null);
    assert.equal(h.store.getState().isAuthenticated, false);
  }
});

test("login and OTP completion reject an unverified success payload without authenticating", async () => {
  const h = harness({ signedIn: false });
  h.api.defaults.adapter = async (config) => ({ status: 200, data: { data: {
    user: { ...user, isEmailVerified: false },
  } }, headers: {}, config });
  await assert.rejects(h.store.getState().login({ email: "person@pg.sharda.ac.in", password: "test" }), /verify your email/);
  assert.equal(h.store.getState().isAuthenticated, false);
  assert.equal(h.store.getState().user, null);
  assert.throws(() => h.store.getState().completeEmailVerification({ ...user, isEmailVerified: false }), /not confirmed/);
  assert.equal(h.store.getState().isAuthenticated, false);
  assert.equal(JSON.parse(h.storage.getItem("auth-storage")).state.isAuthenticated, false);
  h.store.getState().completeEmailVerification(user);
  assert.equal(h.store.getState().isAuthenticated, true);
});

test("profile updates and session checks cannot adopt an unverified user", async () => {
  const h = harness();
  h.store.getState().setUser({ ...user, isEmailVerified: false });
  assert.equal(h.store.getState().user, null);
  assert.equal(h.store.getState().isAuthenticated, false);
  h.api.defaults.adapter = async (config) => ({ status: 200, data: { data: {
    user: { ...user, isEmailVerified: false },
  } }, headers: {}, config });
  await h.store.getState().fetchMe();
  assert.equal(h.store.getState().isAuthenticated, false);
});

test("server auth lookup and login redirects require explicit email verification", async () => {
  for (const isEmailVerified of [false, undefined, "true", true]) {
    const { getServerAuthUser, getServerAuthStatus } = loadModule("lib/server/auth.ts", {
      "next/headers": { cookies: async () => ({ get: () => ({ value: "test-token" }) }) },
      "@/lib/authRedirect": { safeAuthReturnTo },
      "@/lib/authUser": { normalizeAuthUser },
    }, {
      process: { env: {} }, AbortSignal,
      fetch: async () => ({ ok: true, json: async () => ({ data: { user: { ...user, isEmailVerified } } }) }),
    });
    const expected = isEmailVerified === true ? "authenticated" : "unauthenticated";
    assert.equal((await getServerAuthUser()).status, expected);
    assert.equal(await getServerAuthStatus(), expected);
  }
});
