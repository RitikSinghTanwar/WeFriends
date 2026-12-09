import { resolveToonAvatarUrl } from "@/lib/dicebear";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ||
  "http://localhost:8080";

const ACCESS_STORAGE_KEY = "nmf_access_fallback";
const REFRESH_STORAGE_KEY = "nmf_refresh_fallback";
let cachedCsrfToken: string | null = null;
let refreshPromise: Promise<boolean> | null = null;

function readStorageItem(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key) ?? window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function saveStorageItem(key: string, value: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (value) {
      window.localStorage.setItem(key, value);
    } else {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage restriction
  }
}

export function getAccessTokenFallback(): string | null {
  return readStorageItem(ACCESS_STORAGE_KEY);
}

const PUBLIC_AUTH_PREFIXES = [
  "/api/v1/auth/login",
  "/api/v1/auth/register",
  "/api/v1/auth/verify-email",
  "/api/v1/auth/forgot-password",
  "/api/v1/auth/verify-reset-otp",
  "/api/v1/auth/reset-password",
  "/api/v1/auth/forgot-username",
];

function isPublicAuthPath(path: string): boolean {
  return PUBLIC_AUTH_PREFIXES.some((prefix) => path.startsWith(prefix));
}

function isTokenExpiringSoon(token: string, bufferSeconds = 30): boolean {
  try {
    const parts = token.split(".");
    if (parts.length < 2) return true;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    if (typeof payload.exp !== "number") return false;
    return payload.exp * 1000 <= Date.now() + bufferSeconds * 1000;
  } catch {
    return true;
  }
}

export async function ensureFreshAccessToken(): Promise<string | null> {
  const current = readStorageItem(ACCESS_STORAGE_KEY);
  if (current && !isTokenExpiringSoon(current)) {
    return current;
  }
  const hasRefresh = Boolean(readStorageItem(REFRESH_STORAGE_KEY));
  if (!current && !hasRefresh) {
    return null;
  }
  const refreshed = await refreshSessionSingleFlight();
  if (refreshed) {
    return readStorageItem(ACCESS_STORAGE_KEY);
  }
  return readStorageItem(ACCESS_STORAGE_KEY);
}

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors?: Record<string, string>;

  constructor(
    status: number,
    message: string,
    fieldErrors?: Record<string, string>
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

async function ensureCsrfToken(): Promise<string | null> {
  const fromCookie = readCookie("XSRF-TOKEN");
  if (fromCookie) {
    cachedCsrfToken = fromCookie;
    return fromCookie;
  }
  if (cachedCsrfToken) {
    return cachedCsrfToken;
  }
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/auth/csrf`, {
      method: "GET",
      credentials: "include",
    });
    const afterCookie = readCookie("XSRF-TOKEN");
    if (afterCookie) {
      cachedCsrfToken = afterCookie;
      return afterCookie;
    }
    const data = (await res.json()) as { token?: string };
    if (data.token) {
      cachedCsrfToken = data.token;
      return data.token;
    }
  } catch {
    // Ignore transient or cross-site CSRF fetch failures when falling back to Bearer
  }
  return null;
}

async function refreshSessionSingleFlight(): Promise<boolean> {
  if (refreshPromise) {
    return refreshPromise;
  }

  refreshPromise = (async () => {
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      const bearer = readStorageItem(ACCESS_STORAGE_KEY);
      if (bearer) {
        headers["Authorization"] = `Bearer ${bearer}`;
      }
      const refreshFallback = readStorageItem(REFRESH_STORAGE_KEY);
      if (refreshFallback) {
        headers["X-Refresh-Token"] = refreshFallback;
      }
      const csrfToken = await ensureCsrfToken();
      if (csrfToken) {
        headers["X-XSRF-TOKEN"] = csrfToken;
      }

      const refreshRes = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers,
      });

      if (!refreshRes.ok) {
        saveStorageItem(ACCESS_STORAGE_KEY, null);
        saveStorageItem(REFRESH_STORAGE_KEY, null);
        return false;
      }

      const newAccess = refreshRes.headers.get("X-Access-Token");
      if (newAccess) {
        saveStorageItem(ACCESS_STORAGE_KEY, newAccess);
      }
      const newRefresh = refreshRes.headers.get("X-Refresh-Token");
      if (newRefresh) {
        saveStorageItem(REFRESH_STORAGE_KEY, newRefresh);
      }
      return true;
    } catch {
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as {
      detail?: string;
      title?: string;
      message?: string;
      errors?: Record<string, string>;
    };
    const fieldMessage = body.errors
      ? Object.values(body.errors).filter(Boolean).join(" · ")
      : "";
    const msg =
      fieldMessage ||
      body.detail ||
      body.message ||
      body.title ||
      `Request failed with status ${response.status}`;
    return new ApiError(response.status, msg, body.errors);
  } catch {
    return new ApiError(
      response.status,
      `Request failed with status ${response.status}`
    );
  }
}

export function userProfileHref(userId: string): string {
  return `/users?id=${encodeURIComponent(userId)}`;
}

export function resolveBackendMediaUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith("toon:")) return resolveToonAvatarUrl(path);
  if (
    path.startsWith("http://") ||
    path.startsWith("https://") ||
    path.startsWith("data:")
  ) {
    return path;
  }
  return `${API_BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
  options?: { retryOnUnauthorized?: boolean }
): Promise<T> {
  const method = (init?.method || "GET").toUpperCase();
  const isMutating = !["GET", "HEAD", "OPTIONS", "TRACE"].includes(method);
  const isFormData =
    typeof FormData !== "undefined" && init?.body instanceof FormData;

  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...((init?.headers as Record<string, string> | undefined) ?? {}),
  };

  const isPublicAuth = isPublicAuthPath(path);

  if (!isPublicAuth && !headers["Authorization"]) {
    const bearer = readStorageItem(ACCESS_STORAGE_KEY);
    if (bearer) {
      headers["Authorization"] = `Bearer ${bearer}`;
    }
  }

  if (path === "/api/v1/auth/logout") {
    const refreshFallback = readStorageItem(REFRESH_STORAGE_KEY);
    if (refreshFallback) {
      headers["X-Refresh-Token"] = refreshFallback;
    }
  }

  if (isMutating && !isPublicAuth && !path.startsWith("/api/v1/auth/refresh") && !path.startsWith("/api/v1/auth/logout") && !headers["Authorization"]) {
    const csrfToken = await ensureCsrfToken();
    if (csrfToken) {
      headers["X-XSRF-TOKEN"] = csrfToken;
    }
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    method,
    credentials: "include",
    headers,
  });

  const accessHeader = response.headers.get("X-Access-Token");
  if (accessHeader) {
    saveStorageItem(ACCESS_STORAGE_KEY, accessHeader);
  }
  const refreshHeader = response.headers.get("X-Refresh-Token");
  if (refreshHeader) {
    saveStorageItem(REFRESH_STORAGE_KEY, refreshHeader);
  }
  if (path === "/api/v1/auth/logout" && response.ok) {
    saveStorageItem(ACCESS_STORAGE_KEY, null);
    saveStorageItem(REFRESH_STORAGE_KEY, null);
  }

  if (
    response.status === 401 &&
    options?.retryOnUnauthorized !== false &&
    !path.startsWith("/api/v1/auth/login") &&
    !path.startsWith("/api/v1/auth/register") &&
    !path.startsWith("/api/v1/auth/refresh") &&
    !path.startsWith("/api/v1/auth/verify-email") &&
    !path.startsWith("/api/v1/auth/forgot-password") &&
    !path.startsWith("/api/v1/auth/verify-reset-otp") &&
    !path.startsWith("/api/v1/auth/reset-password") &&
    !path.startsWith("/api/v1/auth/forgot-username")
  ) {
    const refreshed = await refreshSessionSingleFlight();
    if (refreshed) {
      return apiFetch<T>(path, init, { retryOnUnauthorized: false });
    }
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
