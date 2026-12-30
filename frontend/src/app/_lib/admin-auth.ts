import type { AuthProvider } from "ra-core";
import { invalidateApiGetCache, requestApi } from "./api-client";
import {
  canCurrentUserExport, clearAuthSession, getStoredAccessToken, getStoredRefreshToken,
  getStoredUserId, getStoredUserRole, isAccessTokenExpired, isCurrentUserAdmin,
  refreshAuthSession, saveAuthSession,
} from "./auth-session";

export const adminAuth: AuthProvider = {
  async login({ username, password }: { username: string; password: string }) {
    const session = await requestApi<Parameters<typeof saveAuthSession>[0]>("/api/auth/login", {
      method: "POST", body: { username: username.trim(), password },
    });
    if (!session?.accessToken) throw new Error("Missing access token");
    saveAuthSession(session);
  },

  async logout() {
    try {
      const refreshToken = getStoredRefreshToken();
      if (refreshToken) {
        await requestApi("/api/auth/logout", { method: "POST", body: { refreshToken } });
      }
    } finally {
      clearAuthSession();
      invalidateApiGetCache();
    }
  },

  async checkAuth() {
    const token = getStoredAccessToken();
    if (token && (!isAccessTokenExpired(token) || await refreshAuthSession())) return;
    clearAuthSession();
    throw new Error("Session expired");
  },

  async checkError(error) {
    if (error?.status === 401 && !getStoredAccessToken()) throw error;
  },

  async getIdentity() {
    const id = getStoredUserId();
    if (!id) throw new Error("Missing user identity");
    return { id };
  },

  async getPermissions() {
    return getStoredUserRole();
  },

  async canAccess({ action, resource }) {
    if (!getStoredAccessToken()) return false;
    if (["users", "laporan-keuangan"].includes(resource) && !isCurrentUserAdmin()) return false;
    return action !== "export" || canCurrentUserExport();
  },
};
