import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import Module, { createRequire } from "node:module";
import path from "node:path";
import { runInNewContext } from "node:vm";
import test from "node:test";
import { JSDOM } from "jsdom";
import ts from "typescript";

const dom = new JSDOM("<!doctype html><html><body><main id='root'></main></body></html>", {
  url: "http://localhost/",
  pretendToBeVisual: true,
});
for (const name of ["window", "document", "navigator", "HTMLElement", "HTMLVideoElement", "HTMLButtonElement", "HTMLInputElement", "HTMLIFrameElement", "HTMLFieldSetElement", "HTMLLegendElement", "Node", "NodeFilter", "Element", "DocumentFragment", "MutationObserver", "Event", "MouseEvent", "KeyboardEvent", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame"]) {
  Object.defineProperty(globalThis, name, { configurable: true, value: dom.window[name] });
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
globalThis.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });

// App Router aliases these modules to Next's bundled React at runtime.
const require = createRequire(import.meta.url);
const React = require("next/dist/compiled/react");
const ReactDOM = require("next/dist/compiled/react-dom");
const load = Module._load;
Module._load = function (id, ...args) {
  if (id === "react") return React;
  if (id === "react-dom") return ReactDOM;
  if (id === "react/jsx-runtime") return require("next/dist/compiled/react/jsx-runtime");
  return load.call(this, id, ...args);
};
const { createRoot } = require("next/dist/compiled/react-dom/client");
const { act } = React;
const exports = {};
const { outputText } = ts.transpileModule(readFileSync(new URL("../components/ui/Modal.tsx", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
});
runInNewContext(outputText, {
  exports,
  require(id) {
    if (id === "@/lib/utils/cn") return { cn: (...values) => values.filter(Boolean).join(" ") };
    return require(id);
  },
});
const { Modal } = exports;

const { create } = require("zustand");
const user = { _id: "author", username: "Student", role: "user", isEmailVerified: true };
const auth = create(() => ({ user, authInitialized: true, authLoading: false }));
const social = create(() => ({
  feed: [], userPosts: new Map(), followStats: new Map(), isLoading: false,
  comments: new Map(), isLoadingComments: new Map(), replies: new Map(), isLoadingReplies: new Map(),
}));
const cache = new Map();
const base = new URL("../", import.meta.url);
function loadSource(filename) {
  if (cache.has(filename)) return cache.get(filename).exports;
  const source = readFileSync(filename, "utf8");
  const mod = { exports: {} };
  cache.set(filename, mod);
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true, target: ts.ScriptTarget.ES2022 },
  });
  const localRequire = (id) => {
    if (id === "@/stores/user/authStore") return { __esModule: true, default: auth };
    if (id === "@/stores/social/social.store") return { useSocialStore: social };
    if (id === "next/navigation") return { useRouter: () => ({ push() {} }) };
    if (id === "next/image") return { __esModule: true, default: (props) => React.createElement("img", Object.fromEntries(Object.entries(props).filter(([name]) => !["priority", "fill", "unoptimized"].includes(name)))) };
    if (id === "next/dynamic") return { __esModule: true, default: (loader) => React.lazy(loader) };
    if (id.startsWith("@/") || id.startsWith(".")) {
      let resolved = id.startsWith("@/") ? new URL(id.slice(2), base).pathname : path.resolve(path.dirname(filename), id);
      if (resolved.startsWith("/D:")) resolved = resolved.slice(1);
      resolved = decodeURIComponent(resolved);
      for (const ext of ["", ".tsx", ".ts", "/index.ts", "/index.tsx"]) {
        try { return loadSource(resolved + ext); } catch (error) { if (error.code !== "ENOENT" && error.code !== "EISDIR") throw error; }
      }
      throw new Error(`Cannot resolve ${id} from ${filename}`);
    }
    return require(id);
  };
  new Function("require", "module", "exports", outputText)(localRequire, mod, mod.exports);
  return mod.exports;
}

test("shared modal opens, closes and reopens without crashing the page", async () => {
  const root = createRoot(document.getElementById("root"));
  let closeCount = 0;
  const render = async (isOpen) => act(async () => {
    root.render(React.createElement(Modal, {
      isOpen, onClose: () => closeCount++, title: "Edit Post",
    }, React.createElement("input", { "aria-label": "Post content", defaultValue: "Existing post" })));
  });
  try {
    await render(false);
    assert.equal(document.querySelector('[role="dialog"]'), null);
    await render(true);
    assert.ok(document.querySelector('[role="dialog"]'));
    assert.equal(document.querySelector("input").value, "Existing post");
    await act(async () => document.querySelector('[aria-label="Close dialog"]').click());
    assert.equal(closeCount, 1);
    await render(false);
    await act(async () => new Promise(resolve => setTimeout(resolve, 50)));
    assert.equal(document.querySelector('[role="dialog"]'), null);
    await render(true);
    assert.ok(document.querySelector('[role="dialog"]'));
  } finally {
    await act(async () => root.unmount());
  }
});

test("post menu opens edit and report dialogs inside the feed hover list", async () => {
  const PostCard = loadSource(decodeURIComponent(new URL("../components/social/PostCard.tsx", import.meta.url).pathname.slice(1))).default;
  const PostHoverList = loadSource(decodeURIComponent(new URL("../components/social/PostHoverList.tsx", import.meta.url).pathname.slice(1))).default;
  const root = createRoot(document.getElementById("root"));
  const post = { _id: "post", content: "Existing post", type: "general", author: user, createdAt: new Date().toISOString(), files: [], likes: 0, commentCount: 0 };
  try {
    for (const [author, action, title] of [[user, "Edit Post", "Edit Post"], [{ ...user, _id: "other" }, "Report Post", "Report Post"]]) {
      await act(async () => root.render(React.createElement(React.Suspense, { fallback: null }, React.createElement(PostHoverList, null, React.createElement(PostCard, { post: { ...post, author } })))));
      await act(async () => document.querySelector('[aria-haspopup="menu"]').click());
      const button = [...document.querySelectorAll("button")].find(button => button.textContent === action);
      assert.ok(button, `${action} is available`);
      await act(async () => button.click());
      assert.ok(document.querySelector('[role="dialog"]'));
      assert.match(document.querySelector('[role="dialog"]').textContent, new RegExp(title));
      await act(async () => document.querySelector('[aria-label="Close dialog"]').click());
      await act(async () => new Promise(resolve => setTimeout(resolve, 50)));
    }
  } finally { await act(async () => root.unmount()); }
});

test("server-loaded sessions show only owner actions on their own regular and anonymous posts", async () => {
  const PostCard = loadSource(decodeURIComponent(new URL("../components/social/PostCard.tsx", import.meta.url).pathname.slice(1))).default;
  const { ServerAuthProvider } = loadSource(decodeURIComponent(new URL("../components/ServerAuthProvider.tsx", import.meta.url).pathname.slice(1)));
  const root = createRoot(document.getElementById("root"));
  const { _id, ...profile } = user;
  const serverUser = { ...profile, id: _id };
  const post = { _id: "post", content: "My post", type: "general", author: user, createdAt: new Date().toISOString(), files: [], likes: 0, commentCount: 0 };
  try {
    auth.setState({ user: null, authInitialized: false });
    for (const isAnonymous of [false, true]) {
      await act(async () => root.render(React.createElement(ServerAuthProvider, { user: serverUser, status: "authenticated" },
        React.createElement(React.Suspense, { fallback: null }, React.createElement(PostCard, { key: String(isAnonymous), post: { ...post, isAnonymous } })))));
      assert.equal(auth.getState().user._id, _id);
      await act(async () => document.querySelector('[aria-label="Post actions"]').click());
      const menu = document.querySelector('[role="menu"]');
      assert.ok(menu);
      assert.deepEqual([...menu.querySelectorAll("button")].map(button => button.textContent.trim()), ["Edit Post", "Delete Post"]);
      await act(async () => document.querySelector('[aria-label="Post actions"]').click());
    }
  } finally { await act(async () => root.unmount()); }
});

test("post actions wait for session resolution and preserve other-author and anonymous actions", async () => {
  const PostCard = loadSource(decodeURIComponent(new URL("../components/social/PostCard.tsx", import.meta.url).pathname.slice(1))).default;
  const root = createRoot(document.getElementById("root"));
  const post = { _id: "post", content: "Another post", type: "general", createdAt: new Date().toISOString(), files: [], likes: 0, commentCount: 0 };
  try {
    await act(async () => auth.setState({ user, authInitialized: false }));
    await act(async () => root.render(React.createElement(React.Suspense, { fallback: null }, React.createElement(PostCard, { post: { ...post, author: user } }))));
    assert.equal(document.querySelector('[aria-label="Post actions"]').disabled, true);
    await act(async () => auth.setState({ authInitialized: true }));
    for (const [author, isAnonymous, expected] of [
      [{ ...user, _id: "other" }, false, ["Follow", "Report Post", "Report User"]],
      [{ _id: null, username: "Anonymous" }, true, ["Report Post"]],
    ]) {
      await act(async () => root.render(React.createElement(React.Suspense, { fallback: null }, React.createElement(PostCard, { key: String(isAnonymous), post: { ...post, author, isAnonymous } }))));
      await act(async () => document.querySelector('[aria-label="Post actions"]').click());
      const menu = document.querySelector('[role="menu"]');
      assert.deepEqual([...menu.querySelectorAll("button")].map(button => button.textContent.trim()), expected);
      await act(async () => document.querySelector('[aria-label="Post actions"]').click());
    }
  } finally {
    await act(async () => root.unmount());
    auth.setState({ user, authInitialized: true, authLoading: false });
  }
});

test("post attachments open the selected media, skip documents and navigate photos and videos", async () => {
  const PostCard = loadSource(decodeURIComponent(new URL("../components/social/PostCard.tsx", import.meta.url).pathname.slice(1))).default;
  const root = createRoot(document.getElementById("root"));
  const files = ["https://example.com/portrait.jpg", "https://example.com/notes.pdf", "https://example.com/wide.PNG?version=2", "https://example.com/clip.webm#video"];
  const post = { _id: "media-post", content: "Mixed attachments", type: "general", author: user, createdAt: new Date().toISOString(), files, likes: 0, commentCount: 0 };
  try {
    await act(async () => root.render(React.createElement(React.Suspense, { fallback: null }, React.createElement(PostCard, { post }))));
    const opener = document.querySelector('[aria-label="Open photo 3 in fullscreen"]');
    assert.ok(opener, "image URLs with query parameters are supported");
    opener.focus();
    await act(async () => opener.click());
    let dialog = document.querySelector('[role="dialog"]');
    assert.ok(dialog);
    assert.equal(dialog.querySelector("img").getAttribute("src"), files[2]);
    assert.match(dialog.textContent, /Photo 2 of 3/);
    await act(async () => dialog.querySelector('[aria-label="Next attachment"]').click());
    assert.equal(dialog.querySelector("video").getAttribute("src"), files[3]);
    assert.equal(dialog.querySelector("video").controls, true);
    assert.equal(dialog.querySelector("video").autoplay, true);
    await act(async () => dialog.querySelector('[aria-label="Next attachment"]').click());
    assert.equal(dialog.querySelector("video"), null, "navigation unmounts video playback");
    assert.equal(dialog.querySelector("img").getAttribute("src"), files[0]);
    await act(async () => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })));
    assert.equal(dialog.querySelector("img").getAttribute("src"), files[2]);
    await act(async () => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    assert.equal(document.querySelector('[role="dialog"]'), null);
    assert.equal(document.activeElement, opener, "closing restores focus to the selected thumbnail");
    await act(async () => document.querySelector('[aria-label="Open video 4 in fullscreen"]').click());
    dialog = document.querySelector('[role="dialog"]');
    assert.equal(dialog.querySelector("video").getAttribute("src"), files[3]);
    await act(async () => dialog.querySelector('[aria-label="Close media viewer"]').click());
    assert.equal(document.querySelector('[role="dialog"]'), null);
  } finally { await act(async () => root.unmount()); }
});

test("media viewer supports swipe navigation, native fullscreen and load errors", async () => {
  const PostMediaViewer = loadSource(decodeURIComponent(new URL("../components/social/PostMediaViewer.tsx", import.meta.url).pathname.slice(1))).default;
  const root = createRoot(document.getElementById("root"));
  const items = [{ src: "https://example.com/portrait.jpg", type: "image", fileIndex: 0 }, { src: "https://example.com/wide.jpg", type: "image", fileIndex: 1 }];
  let closeCount = 0;
  try {
    await act(async () => root.render(React.createElement(PostMediaViewer, { items, initialIndex: 0, onClose: () => closeCount++ })));
    const dialog = document.querySelector('[role="dialog"]');
    const panel = dialog.querySelector("header").parentElement;
    const stage = dialog.querySelector("img").parentElement;
    const touch = (type, x, y) => {
      const event = new Event(type, { bubbles: true });
      Object.defineProperty(event, type === "touchstart" ? "touches" : "changedTouches", { value: [{ clientX: x, clientY: y }] });
      return event;
    };
    await act(async () => {
      stage.dispatchEvent(touch("touchstart", 250, 200));
      stage.dispatchEvent(touch("touchend", 100, 205));
    });
    assert.equal(dialog.querySelector("img").getAttribute("src"), items[1].src);
    panel.requestFullscreen = async () => {
      Object.defineProperty(document, "fullscreenElement", { configurable: true, value: panel });
      document.dispatchEvent(new Event("fullscreenchange"));
    };
    document.exitFullscreen = async () => {
      Object.defineProperty(document, "fullscreenElement", { configurable: true, value: null });
      document.dispatchEvent(new Event("fullscreenchange"));
    };
    await act(async () => dialog.querySelector('[aria-label="Enter fullscreen"]').click());
    assert.ok(dialog.querySelector('[aria-label="Exit fullscreen"]'));
    await act(async () => dialog.querySelector("img").dispatchEvent(new Event("error")));
    assert.match(dialog.querySelector('[role="alert"]').textContent, /couldn't be loaded/);
    await act(async () => dialog.querySelector('[aria-label="Close media viewer"]').click());
    assert.equal(closeCount, 1);
    assert.equal(document.fullscreenElement, null);
  } finally {
    await act(async () => root.unmount());
    delete document.fullscreenElement;
    delete document.exitFullscreen;
  }
});
