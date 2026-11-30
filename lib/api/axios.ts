// lib/axios.ts
import axios from "axios";
import toast from "react-hot-toast";
import { getLoginUrl } from "@/lib/authRedirect";

// Same-origin path, proxied to the real backend by the rewrite in
// next.config.ts — see the comment there for why this can't be the
// backend's own (cross-site) URL directly.
const api = axios.create({
  baseURL: "/api/proxy",
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 50000,
});

let refreshPromise: Promise<unknown> | null = null;
let sessionExpiryPromise: Promise<void> | null = null;

const getPersistedAuthState = () => {
  if (typeof window === "undefined") return null;

  try {
    const rawState = localStorage.getItem("auth-storage");
    if (!rawState) return null;

    return JSON.parse(rawState) as {
      state?: { isAuthenticated?: boolean; user?: unknown };
    };
  } catch {
    return null;
  }
};

const wasPreviouslyAuthenticated = () => {
  const state = getPersistedAuthState()?.state;
  return Boolean(state?.isAuthenticated || state?.user);
};

function expireSession(): Promise<void> {
  if (!sessionExpiryPromise) {
    sessionExpiryPromise = (async () => {
      // Load lazily: the auth store itself imports this API client.
      const { default: useAuthStore } = await import("@/stores/user/authStore");
      const state = useAuthStore.getState();
      const hadSession = Boolean(state.isAuthenticated || state.user || wasPreviouslyAuthenticated());
      // Zustand persists this update too. Removing localStorage alone leaves
      // mounted guards believing the user is still signed in.
      state.clearSession();

      if (typeof window !== "undefined" && hadSession) {
        toast.error("Your session has expired. Please sign in again.");
        if (window.location.pathname !== "/auth/login" && window.location.pathname !== "/login") {
          window.location.replace(getLoginUrl());
        }
      }
    })();
  }
  return sessionExpiryPromise;
}

api.interceptors.response.use(
  (response) => {
    // A new sign-in starts a new session, including sign-ins without reloads.
    if (["/auth/login", "/auth/verify-email"].includes(response.config.url || "")) {
      sessionExpiryPromise = null;
    }
    return response;
  },
  async (error) => {
    const originalRequest = error.config;
    const requestUrl = originalRequest?.url || "";
    const isAuthMeRequest = requestUrl.includes("/auth/me");
    const isSessionRequest = ![
      "/auth/refresh-token", "/auth/login", "/auth/logout", "/auth/logout-all",
    ].some((path) => requestUrl.includes(path));
    if (error.response?.status === 401 && isSessionRequest && sessionExpiryPromise) {
      await sessionExpiryPromise;
      return Promise.reject(error);
    }
    // A refreshed access token was rejected too. Do not refresh it again.
    if (error.response?.status === 401 && isSessionRequest && originalRequest?._retry) {
      await expireSession();
      return Promise.reject(error);
    }
    const canAttemptRefresh =
      error.response?.status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      isSessionRequest &&
      (!isAuthMeRequest || wasPreviouslyAuthenticated());

    if (canAttemptRefresh) {
      originalRequest._retry = true;

      if (!refreshPromise) {
        refreshPromise = api.post("/auth/refresh-token").finally(() => {
          refreshPromise = null;
        });
      }

      try {
        await refreshPromise;
        return api(originalRequest);
      } catch (refreshError) {
        // Network failures and backend outages do not prove the session
        // expired; preserve it so the user can retry when service returns.
        const status = (refreshError as { response?: { status?: number } })?.response?.status;
        if (status === 401 || status === 403) await expireSession();
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  },
);

export default api;
