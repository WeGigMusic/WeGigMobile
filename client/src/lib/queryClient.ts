import { QueryClient, QueryFunction } from "@tanstack/react-query";

async function readErrorMessage(res: Response): Promise<string> {
  const contentType = res.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    try {
      const data = await res.json();
      if (typeof data?.message === "string") return data.message;
      if (typeof data?.error === "string") {
        if (Array.isArray(data?.details)) {
          return `${data.error}: ${data.details.join(", ")}`;
        }
        return data.error;
      }
      return JSON.stringify(data);
    } catch {
      // fall through to text
    }
  }

  const text = (await res.text()) || res.statusText;
  return text;
}

async function throwIfResNotOk(res: Response) {
  if (!res.ok) {
    const msg = await readErrorMessage(res);
    throw new Error(`${res.status}: ${msg}`);
  }
}

/**
 * Normalizes URLs so we never accidentally fetch relative to the current route
 * (e.g. "/add") which would produce "/add/search?...".
 *
 * Rules:
 * - absolute http(s) URLs pass through
 * - root-relative URLs (starting with "/") pass through
 * - everything else gets prefixed with "/" to make it root-relative
 */
function normalizeApiUrl(url: string): string {
  const u = (url ?? "").trim();
  if (!u) return u;

  if (u.startsWith("http://") || u.startsWith("https://")) return u;
  if (u.startsWith("/")) return u;

  return `/${u}`;
}

/**
 * Backwards-compatible: returns the raw Response.
 * Use apiRequestJson<T>() if you want parsed JSON back.
 */
export async function apiRequest(
  method: string,
  url: string,
  data?: unknown,
): Promise<Response> {
  const normalizedUrl = normalizeApiUrl(url);

  const res = await fetch(normalizedUrl, {
    method,
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
    credentials: "include",
  });

  await throwIfResNotOk(res);
  return res;
}

/**
 * Preferred for mutations that need the response body.
 */
export async function apiRequestJson<T>(
  method: string,
  url: string,
  data?: unknown,
): Promise<T> {
  const res = await apiRequest(method, url, data);
  return (await res.json()) as T;
}

type UnauthorizedBehavior = "returnNull" | "throw";

export const getQueryFn: <T>(options: {
  on401: UnauthorizedBehavior;
}) => QueryFunction<T> =
  ({ on401: unauthorizedBehavior }) =>
  async ({ queryKey }) => {
    const raw = queryKey.join("/") as string;
    const normalizedUrl = normalizeApiUrl(raw);

    const res = await fetch(normalizedUrl, {
      credentials: "include",
    });

    if (unauthorizedBehavior === "returnNull" && res.status === 401) {
      return null as any;
    }

    await throwIfResNotOk(res);
    return (await res.json()) as T;
  };

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryFn: getQueryFn({ on401: "throw" }),
      refetchInterval: false,
      refetchOnWindowFocus: false,
      staleTime: Infinity,
      retry: false,
    },
    mutations: {
      retry: false,
    },
  },
});
