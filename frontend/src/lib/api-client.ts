const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") ||
  "http://localhost:8080";

const ACCESS_STORAGE_KEY = "nmf_access_fallback";
let cachedCsrfToken: string | null = null;

function readAccessFallback(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(ACCESS_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getAccessTokenFallback(): string | null {
  return readAccessFallback();
}

function saveAccessFallback(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      window.sessionStorage.setItem(ACCESS_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(ACCESS_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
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
  const res = await fetch(`${API_BASE_URL}/api/v1/auth/csrf`, {
    method: "GET",
    credentials: "include",
  });
  const afterCookie = readCookie("XSRF-TOKEN");
  if (afterCookie) {
    cachedCsrfToken = afterCookie;
    return afterCookie;
  }
  try {
    const data = (await res.json()) as { token?: string };
    if (data.token) {
      cachedCsrfToken = data.token;
      return data.token;
    }
  } catch {
    // Ignore malformed csrf response
  }
  return null;
}

async function parseErrorResponse(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as {
      detail?: string;
      title?: string;
      message?: string;
      errors?: Record<string, string>;
    };
    const msg =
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

export function resolveBackendMediaUrl(path?: string | null): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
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

  if (!headers["Authorization"]) {
    const bearer = readAccessFallback();
    if (bearer) {
      headers["Authorization"] = `Bearer ${bearer}`;
    }
  }

  if (isMutating) {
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
    saveAccessFallback(accessHeader);
  }
  if (path === "/api/v1/auth/logout" && response.ok) {
    saveAccessFallback(null);
  }

  if (
    response.status === 401 &&
    options?.retryOnUnauthorized !== false &&
    !path.startsWith("/api/v1/auth/login") &&
    !path.startsWith("/api/v1/auth/register") &&
    !path.startsWith("/api/v1/auth/refresh") &&
    !path.startsWith("/api/v1/auth/verify-email") &&
    !path.startsWith("/api/v1/auth/forgot-password") &&
    !path.startsWith("/api/v1/auth/reset-password")
  ) {
    const refreshRes = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers,
    });
    if (refreshRes.ok) {
      const refreshedToken = refreshRes.headers.get("X-Access-Token");
      if (refreshedToken) {
        saveAccessFallback(refreshedToken);
      }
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
