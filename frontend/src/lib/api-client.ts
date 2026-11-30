/**
 * Centralized API Client with JWT Auth & Multi-Tenant X-Clinic-ID header injection.
 * Resolves LAN / localhost backend URL dynamically when NEXT_PUBLIC_API_URL is unset,
 * and enforces a 10s request timeout so unreachable servers never hang UI spinners.
 */
export const getBaseUrl = (): string => {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (typeof window !== "undefined") {
    const host = window.location.hostname || "localhost";
    return `http://${host}:8000/api/v1`;
  }
  return process.env.BACKEND_INTERNAL_URL
    ? `${process.env.BACKEND_INTERNAL_URL.replace(/\/$/, "")}/api/v1`
    : "http://127.0.0.1:8000/api/v1";
};

export const API_BASE_URL = getBaseUrl();

interface FetchOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
  timeout?: number;
}

let isRedirectingToLogin = false;

const isPublicRoute = (rawUrl: string) => {
  const lower = rawUrl.toLowerCase();
  return (
    lower.includes("/public") ||
    lower.includes("/settings/public") ||
    lower.includes("/auth/login") ||
    lower.includes("/auth/register") ||
    lower.includes("/auth/patient-register") ||
    lower.includes("/cms") ||
    lower.includes("/specialties") ||
    lower.includes("/doctors") ||
    lower.includes("/nurses") ||
    lower.includes("/lab-tests") ||
    lower.includes("/queue/live")
  );
};

export async function apiClient<T>(endpoint: string, options: FetchOptions = {}): Promise<T> {
  const baseUrl = getBaseUrl();
  const cleanEndpoint = endpoint.replace(/^\/?api\/v1\/?/, "/");
  const normalizedEndpoint = cleanEndpoint.startsWith("/") ? cleanEndpoint : `/${cleanEndpoint}`;
  let url = `${baseUrl}${normalizedEndpoint}`;

  if (options.params) {
    const searchParams = new URLSearchParams();
    Object.entries(options.params).forEach(([key, val]) => {
      if (val !== undefined) searchParams.append(key, String(val));
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += `?${queryString}`;
    }
  }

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

  const controller = new AbortController();
  const timeoutMs = options.timeout ?? 10000;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      ...options,
      headers,
      signal: options.signal ?? controller.signal,
    });
  } catch (err: any) {
    if (err?.name === "AbortError" || err instanceof TypeError) {
      throw new Error(
        "Cannot reach backend server on port 8000. Please ensure FastAPI (uvicorn) is running."
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
  }

  if (response.status === 401 && typeof window !== "undefined") {
    const isPublic = isPublicRoute(url);
    const isAuthMe = url.includes("/auth/me");
    const isPublicPage =
      window.location.pathname === "/" ||
      window.location.pathname.startsWith("/login") ||
      window.location.pathname.startsWith("/register") ||
      window.location.pathname.startsWith("/specialties") ||
      window.location.pathname.startsWith("/nurses") ||
      window.location.pathname.startsWith("/lab-facilities") ||
      window.location.pathname.startsWith("/queue/display");

    // Only clean session if explicitly on /api/v1/auth/me or if the user is strictly inside a protected route
    // Never wipe tokens when visiting "/" or navigating between public pages
    if (token && !isPublic && (isAuthMe || !isPublicPage)) {
      if (!isRedirectingToLogin && !window.location.pathname.startsWith("/login")) {
        isRedirectingToLogin = true;
        localStorage.removeItem("access_token");
        localStorage.removeItem("token");
        localStorage.removeItem("refresh_token");
        localStorage.removeItem("user_info");
        localStorage.removeItem("user");
        localStorage.removeItem("active_clinic_id");

        const currentPath = window.location.pathname + window.location.search;
        const redirectParam = currentPath && currentPath !== "/" ? `?redirect=${encodeURIComponent(currentPath)}` : "";
        window.location.href = `/login${redirectParam}`;
      }
    }
    throw new Error("Session expired or unauthorized. Please log in again.");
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
