import { create } from "zustand";
import { persist } from "zustand/middleware";
import { login, logout, logoutAll, getMe } from "@/lib/api/user/auth.api";
import { User } from "@/lib/api/user/user.api";
import { normalizeAuthUser } from "@/lib/authUser";

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  authLoading: boolean;
  authInitialized: boolean;
  lastLoginTime: number | null;

  login: (data: { email: string; password: string }) => Promise<void>;
  /**
   * Signs the user in from the response to a successful email
   * verification. The server has already issued the session cookies by
   * that point (see the backend's verifyEmail controller), so there is
   * nothing left to request — this just moves the client into the same
   * authenticated state a login would produce.
   */
  completeEmailVerification: (user: User) => void;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  fetchMe: () => Promise<void>;
  clearSession: () => void;
  setAuthLoading: (loading: boolean) => void;
  setAuthInitialized: (initialized: boolean) => void;
  setUser: (user: User | null) => void;
}

const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: false,
      authLoading: false,
      authInitialized: false,
      lastLoginTime: null,

      clearSession: () => set({
        user: null,
        isAuthenticated: false,
        authLoading: false,
        authInitialized: true,
        lastLoginTime: null,
      }),

      setAuthLoading: (loading) => set({ authLoading: loading }),
      setAuthInitialized: (initialized) =>
        set({ authInitialized: initialized }),

      setUser: (payload) => {
        const user = normalizeAuthUser(payload);
        set({
          user,
          isAuthenticated: Boolean(user),
        });
      },

      login: async (data) => {
        const res = await login(data);
        const user = normalizeAuthUser(res.data.data.user);
        if (!user) {
          set({ user: null, isAuthenticated: false, lastLoginTime: null, authLoading: false, authInitialized: true });
          throw new Error("Please verify your email before logging in");
        }
        set({
          user,
          isAuthenticated: Boolean(user),
          authLoading: false,
          authInitialized: true,
          lastLoginTime: Date.now(),
        });
      },

      completeEmailVerification: (payload) => {
        const user = normalizeAuthUser(payload);
        if (!user) {
          set({ user: null, isAuthenticated: false, lastLoginTime: null, authLoading: false, authInitialized: true });
          throw new Error("Email verification was not confirmed. Please try again.");
        }
        set({
          user,
          isAuthenticated: Boolean(user),
          authLoading: false,
          authInitialized: true,
          lastLoginTime: Date.now(),
        });
      },

      logout: async () => {
        // Clear local state regardless of API response
        // (handles cases where session already expired on backend)
        try {
          await logout();
        } catch (error) {
          // Ignore 401 errors - session might already be expired
          console.log("Logout API error (ignored):", error);
        }
        set({
          user: null,
          isAuthenticated: false,
          authLoading: false,
          authInitialized: true,
          lastLoginTime: null,
        });
      },

      logoutAll: async () => {
        try {
          await logoutAll();
        } catch (error) {
          console.log("Logout all API error (ignored):", error);
        }
        set({
          user: null,
          isAuthenticated: false,
          authLoading: false,
          authInitialized: true,
          lastLoginTime: null,
        });
      },

      fetchMe: async () => {
        try {
          const res = await getMe();
          const user = normalizeAuthUser(res.data.data.user);
          set({
            user,
            isAuthenticated: Boolean(user),
            authLoading: false,
            authInitialized: true,
          });
        } catch (error) {
          const status = (error as { response?: { status?: number } })
            ?.response?.status;
          if (status === 401 || status === 403) {
            set({
              user: null,
              isAuthenticated: false,
              authLoading: false,
              authInitialized: true,
              lastLoginTime: null,
            });
            return;
          }

          set({ authLoading: false, authInitialized: true });
        }
      },
    }),
    {
      name: "auth-storage",
      // Repair sessions persisted before all auth entry points normalized IDs.
      merge: (persistedState, currentState) => {
        if (!persistedState) return currentState;
        const saved = persistedState as Partial<Pick<AuthState, "user" | "isAuthenticated">>;
        const user = normalizeAuthUser(saved?.user);
        return {
          ...currentState,
          user,
          isAuthenticated: Boolean(saved?.isAuthenticated && user),
        };
      },
      partialize: (state) => ({
        user: state.user,
        isAuthenticated: state.isAuthenticated,
      }),
    },
  ),
);

export default useAuthStore;
export { useAuthStore };
