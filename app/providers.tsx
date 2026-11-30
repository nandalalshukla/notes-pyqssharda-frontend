"use client";

import { useEffect, useSyncExternalStore } from "react";
import useAuthStore from "@/stores/user/authStore";

const subscribeToHydration = (onChange: () => void) =>
  useAuthStore.persist?.onFinishHydration(onChange) ?? (() => {});
const hasHydrated = () => useAuthStore.persist?.hasHydrated() ?? true;

/**
 * Restores the signed-in session on load, then keeps rendering out of the
 * way.
 *
 * This used to return `null` until Zustand had rehydrated from
 * localStorage and `/auth/me` had answered — which meant the entire site
 * rendered as an empty page on the server. Search engines were served a
 * blank document for every route, and the first paint for real users was
 * an empty screen until JavaScript had downloaded, parsed and completed a
 * round trip.
 *
 * Pages now render immediately and independently of it. The thing that
 * gate was protecting against — showing signed-out UI for a moment to
 * someone who is signed in — is handled where it belongs: `AuthGuard`
 * holds protected pages until `authLoading` clears, and public pages are
 * supposed to render for signed-out visitors anyway.
 */
export default function AuthProviders() {
  const hydrated = useSyncExternalStore(
    subscribeToHydration,
    hasHydrated,
    () => false,
  );
  const { fetchMe, setAuthLoading, setAuthInitialized } = useAuthStore();

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;

    const initAuth = async () => {
      // Dashboard and login routes receive the authoritative session from
      // the server. Do not race it with a browser-side session refresh.
      if (
        typeof window !== "undefined" &&
        (window.location.pathname.startsWith("/library/dashboard") ||
          window.location.pathname === "/auth/login" ||
          window.location.pathname === "/login")
      ) {
        setAuthLoading(false);
        setAuthInitialized(true);
        return;
      }

      const { isAuthenticated, user } = useAuthStore.getState();
      if (!isAuthenticated && !user) {
        setAuthInitialized(true);
        return;
      }

      setAuthLoading(true);
      try {
        await fetchMe();
      } finally {
        if (!cancelled) {
          setAuthLoading(false);
        }
      }
    };

    initAuth();

    return () => {
      cancelled = true;
    };
  }, [hydrated, fetchMe, setAuthLoading, setAuthInitialized]);

  // Renders nothing. It used to wrap the page, which put the whole app
  // behind a client component boundary — the server then streamed the
  // footer out before the page content, so the main content of every page
  // appeared *after* the footer in the HTML a crawler reads. As an
  // effect-only sibling it does the same job without owning the tree.
  return null;
}
