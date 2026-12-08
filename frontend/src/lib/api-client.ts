/**
 * Centralized API Client with JWT Auth & Multi-Tenant X-Clinic-ID header injection.
 * Uses NEXT_PUBLIC_API_URL (defaulting to https://doctorms.onrender.com) as the base URL,
 * and enforces a 60s request timeout so Render cold starts never hang or fail prematurely.
 */
const DEFAULT_BACKEND_ORIGIN = "https://doctorms.onrender.com";
export const DEFAULT_REQUEST_TIMEOUT_MS = 60000;

export const getBaseUrl = (): string => {
  if (typeof window === "undefined" && process.env.BACKEND_INTERNAL_URL) {
    const internal = process.env.BACKEND_INTERNAL_URL.trim().replace(/\/+$/, "");
    return internal.endsWith("/api/v1") ? internal : `${internal}/api/v1`;
  }
  const raw = (process.env.NEXT_PUBLIC_API_URL || DEFAULT_BACKEND_ORIGIN)
    .trim()
    .replace(/\/+$/, "");
  return raw.endsWith("/api/v1") ? raw : `${raw}/api/v1`;
};

export const API_BASE_URL = getBaseUrl();

export function buildApiUrl(endpoint: string, params?: Record<string, string | number | boolean | undefined>): string {
  const baseUrl = getBaseUrl();
  const cleanEndpoint = endpoint.replace(/^\/?api\/v1\/?/, "/");
  const normalizedEndpoint = cleanEndpoint.startsWith("/") ? cleanEndpoint : `/${cleanEndpoint}`;
  let url = `${baseUrl}${normalizedEndpoint}`;

  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined) searchParams.append(key, String(val));
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += `?${queryString}`;
    }
  }
  return url;
}

interface FetchOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
  timeout?: number;
}

export async function apiFetch(endpoint: string, options: FetchOptions = {}): Promise<Response> {
  const { params, timeout, ...init } = options;
  const url = buildApiUrl(endpoint, params);
  const timeoutMs = timeout ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const ctrl = new AbortController();
  const tId = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: init.signal ?? ctrl.signal });
  } finally {
    clearTimeout(tId);
  }
}

let isRedirectingToLogin = false;
let refreshPromise: Promise<string | null> | null = null;

const isPublicRoute = (rawUrl: string) => {
  try {
    const pathname = new URL(rawUrl, "http://localhost").pathname.toLowerCase();
    const apiPath = pathname.replace(/^\/api\/v1/, "");
    return (
      apiPath === "/public" ||
      apiPath.startsWith("/public/") ||
      apiPath === "/settings/public" ||
      apiPath === "/auth/login" ||
      apiPath === "/auth/register" ||
      apiPath === "/auth/patient-register" ||
      apiPath === "/auth/refresh" ||
      apiPath === "/cms" ||
      apiPath.startsWith("/cms/") ||
      apiPath === "/specialties" ||
      apiPath.startsWith("/specialties/") ||
      apiPath === "/doctors" ||
      apiPath === "/doctors/public" ||
      apiPath.startsWith("/lab-tests") ||
      apiPath.startsWith("/queue/live")
    );
  } catch {
    return false;
  }
};

const isPublicFrontendPage = (pathname: string) => {
  return (
    pathname === "/" ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/register") ||
    pathname.startsWith("/doctors") ||
    pathname.startsWith("/departments") ||
    pathname.startsWith("/specialties") ||
    pathname.startsWith("/nurses") ||
    pathname.startsWith("/lab-facilities") ||
    pathname.startsWith("/queue/display") ||
    pathname.startsWith("/about") ||
    pathname.startsWith("/contact") ||
    pathname.startsWith("/health-tips") ||
    pathname.startsWith("/sample-collection") ||
    pathname.startsWith("/verify-rx")
  );
};

export async function apiClient<T>(endpoint: string, options: FetchOptions = {}): Promise<T> {
  const url = buildApiUrl(endpoint, options.params);

  const token = typeof window !== "undefined"
    ? (localStorage.getItem("access_token") || localStorage.getItem("token"))
    : null;
  const activeClinicId = typeof window !== "undefined" ? localStorage.getItem("active_clinic_id") : null;

  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(options.headers as Record<string, string>),
  };
  if (isFormData) {
    delete headers["Content-Type"];
    delete headers["content-type"];
  }

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  if (activeClinicId) {
    headers["X-Clinic-ID"] = activeClinicId;
  }

  const timeoutMs = options.timeout ?? DEFAULT_REQUEST_TIMEOUT_MS;

  // Perform a single fetch with the given init, enforcing the request timeout.
  async function doFetch(init: RequestInit, targetUrl: string = url): Promise<Response> {
    const ctrl = new AbortController();
    const tId = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(targetUrl, { ...init, signal: init.signal ?? ctrl.signal });
    } catch (err: any) {
      if (err?.name === "AbortError") {
        throw new Error(
          "Request timed out. The backend server may be starting up—please try again."
        );
      }
      if (err instanceof TypeError) {
        throw new Error(
          "Cannot reach backend server. Please verify the API URL and your network connection."
        );
      }
      throw err;
    } finally {
      clearTimeout(tId);
    }
  }

  let response: Response;
  try {
    response = await doFetch({ ...options, headers });
  } catch (err: any) {
    throw err;
  }

  // 401 handling with silent token refresh before forcing a login redirect.
  if (response.status === 401 && typeof window !== "undefined") {
    const hadToken = !!token;
    const isPublic = isPublicRoute(url);
    const isAuthMe = url.includes("/auth/me");
    const isRefresh = url.includes("/auth/refresh");
    const isPublicPage = isPublicFrontendPage(window.location.pathname);

    const shouldWipeSession =
      hadToken &&
      !isPublic &&
      (isAuthMe || !isPublicPage) &&
      !window.location.pathname.startsWith("/login");

    // Attempt silent refresh using the refresh token before destroying the session.
    const refreshToken = localStorage.getItem("refresh_token");
    const canRefresh =
      shouldWipeSession &&
      !!refreshToken &&
      !isRefresh &&
      !isAuthMe &&
      !isRedirectingToLogin;

    if (canRefresh && refreshToken) {
      try {
        if (!refreshPromise) {
          refreshPromise = (async () => {
            try {
              const refreshRes = await doFetch(
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ refresh_token: refreshToken }),
                },
                buildApiUrl("/auth/refresh")
              );
              if (!refreshRes.ok) return null;
              const data = await refreshRes.json();
              if (data?.access_token) {
                localStorage.setItem("access_token", data.access_token);
                localStorage.setItem("token", data.access_token);
                if (data.refresh_token) {
                  localStorage.setItem("refresh_token", data.refresh_token);
                }
                if (data.user) {
                  localStorage.setItem("user_info", JSON.stringify(data.user));
                  localStorage.setItem("user", JSON.stringify(data.user));
                }
                return data.access_token as string;
              }
              return null;
            } catch {
              return null;
            } finally {
              refreshPromise = null;
            }
          })();
        }

        const freshAccessToken = await refreshPromise;
        if (freshAccessToken) {
          const retryHeaders: Record<string, string> = { ...headers };
          retryHeaders["Authorization"] = `Bearer ${freshAccessToken}`;
          response = await doFetch({ ...options, headers: retryHeaders });
        }
      } catch {
        // Fall through to session wipe below.
      }
    }

    // Only wipe + redirect if an actual logged-in session existed and failed with unrecovered 401.
    if (response.status === 401 && shouldWipeSession && !isRedirectingToLogin) {
      isRedirectingToLogin = true;
      localStorage.removeItem("access_token");
      localStorage.removeItem("token");
      localStorage.removeItem("refresh_token");
      localStorage.removeItem("user_info");
      localStorage.removeItem("user");
      localStorage.removeItem("active_clinic_id");
      try {
        sessionStorage.setItem("auth_session_expired", "1");
      } catch {}

      const currentPath = window.location.pathname + window.location.search;
      const redirectParam = currentPath && currentPath !== "/" ? `?redirect=${encodeURIComponent(currentPath)}` : "";
      window.location.href = `/login${redirectParam}`;
    }

    if (response.status === 401) {
      throw new Error(
        hadToken
          ? "Session expired or unauthorized. Please log in again."
          : "Authentication required. Please log in."
      );
    }
  }

  if (response.status === 403) {
    // 403 Forbidden: NEVER clear localStorage or redirect! Only report permission error.
    let permissionMsg = "You do not have permission to access this resource.";
    try {
      const errorData = await response.json();
      if (typeof errorData.detail === "string") {
        permissionMsg = errorData.detail;
      } else if (errorData.message) {
        permissionMsg = errorData.message;
      }
    } catch { }
    throw new Error(permissionMsg);
  }

  if (!response.ok) {
    let errorMessage = `Request failed with status ${response.status}`;
    let errorData: any = null;
    try {
      errorData = await response.json();
      if (typeof errorData.detail === "string") {
        errorMessage = errorData.detail;
      } else if (Array.isArray(errorData.detail)) {
        errorMessage = errorData.detail
          .map((d: any) => `${d.loc ? d.loc.slice(1).join('.') + ': ' : ''}${d.msg || JSON.stringify(d)}`)
          .join("; ");
      } else if (errorData.message) {
        errorMessage = errorData.message;
      } else if (errorData.detail) {
        errorMessage = JSON.stringify(errorData.detail);
      }
    } catch {
      try {
        const text = await response.text();
        if (text) errorMessage = text.slice(0, 200);
      } catch { }
    }
    const apiError: any = new Error(errorMessage);
    apiError.status = response.status;
    apiError.response = { status: response.status, data: errorData };
    throw apiError;
  }

  return response.json();
}
