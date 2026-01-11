export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit & { timeoutMs?: number } = {},
) {
  const timeoutMs = init.timeoutMs ?? 12_000;

  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(input, {
      ...init,
      signal: controller.signal,
    });
    return res;
  } finally {
    clearTimeout(id);
  }
}

export async function parseResponseSafely(res: Response) {
  const ct = res.headers.get("content-type") ?? "";

  try {
    if (ct.includes("application/json")) return await res.json();
    const text = await res.text();
    if (!text) return null;
    // Some backends return JSON but with wrong content-type; try to parse.
    try {
      return JSON.parse(text);
    } catch {
      return { raw: text };
    }
  } catch {
    return null;
  }
}
