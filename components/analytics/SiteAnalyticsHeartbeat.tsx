"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import api from "@/lib/api/axios";
import { publishSiteMetrics } from "@/lib/siteMetrics";
import useAuthStore from "@/stores/user/authStore";

const HEARTBEAT_INTERVAL_MS = 45_000;
let fallbackBrowserId: string | null = null;
let currentPageView: { pathname: string; id: string } | null = null;

const createId = () => crypto.randomUUID();

const getPageViewId = (pathname: string) => {
  if (!currentPageView || currentPageView.pathname !== pathname) {
    currentPageView = { pathname, id: createId() };
  }
  return currentPageView.id;
};

const getBrowserId = () => {
  try {
    const existing = window.localStorage.getItem("site-analytics-browser-id");
    if (existing && /^[0-9a-f-]{36}$/i.test(existing)) return existing;

    const id = createId();
    window.localStorage.setItem("site-analytics-browser-id", id);
    return id;
  } catch {
    // Storage can be disabled in private browsing. Keep a tab-local identity
    // so presence still works without making the page depend on storage.
    fallbackBrowserId ??= createId();
    return fallbackBrowserId;
  }
};

export default function SiteAnalyticsHeartbeat() {
  const pathname = usePathname();
  const userId = useAuthStore((state) => state.user?._id);

  useEffect(() => {
    let mounted = true;
    let inFlight = false;
    const controller = new AbortController();
    const browserId = getBrowserId();
    const pageViewId = getPageViewId(pathname);

    const pulse = async () => {
      if (inFlight || !mounted) return;
      inFlight = true;
      try {
        const response = await api.post(
          userId ? "/social/analytics/pulse/authenticated" : "/social/analytics/pulse",
          { browserId, pageViewId },
          { timeout: 15_000, signal: controller.signal },
        );
        const data = response.data?.data;
        if (
          mounted &&
          typeof data?.totalPageViews === "number" &&
          typeof data?.onlineNow === "number"
        ) {
          publishSiteMetrics({
            totalPageViews: data.totalPageViews,
            onlineNow: data.onlineNow,
          });
        }
      } catch {
        // Analytics are best-effort; feed navigation must work if the
        // metrics endpoint is unavailable or a request is rate limited.
      } finally {
        inFlight = false;
      }
    };

    void pulse();
    const intervalId = window.setInterval(pulse, HEARTBEAT_INTERVAL_MS);
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") void pulse();
    };
    document.addEventListener("visibilitychange", refreshWhenVisible);

    return () => {
      mounted = false;
      controller.abort();
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
    };
  }, [pathname, userId]);

  return null;
}
