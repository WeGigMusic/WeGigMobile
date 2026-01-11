export type OfflineGigDraftStatus =
  | "pending"
  | "syncing"
  | "needs_review"
  | "synced"
  | "failed";

export type OfflineGigDraft = {
  id: string;
  createdAt: number;
  updatedAt: number;
  payload: any; // this is exactly what you'd POST to /api/gigs
  status: OfflineGigDraftStatus;
  lastError?: string;
};

const KEY = "wegig:offlineGigDrafts:v1";

function safeParse<T>(raw: string | null, fallback: T): T {
  try {
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function loadOfflineDrafts(): OfflineGigDraft[] {
  return safeParse<OfflineGigDraft[]>(localStorage.getItem(KEY), []);
}

export function saveOfflineDrafts(drafts: OfflineGigDraft[]) {
  localStorage.setItem(KEY, JSON.stringify(drafts));
}

export function addOfflineGigDraft(payload: any): OfflineGigDraft {
  const now = Date.now();
  const draft: OfflineGigDraft = {
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    payload,
    status: "pending",
  };

  const drafts = loadOfflineDrafts();
  drafts.unshift(draft);
  saveOfflineDrafts(drafts);

  return draft;
}

export function updateOfflineGigDraft(
  id: string,
  patch: Partial<OfflineGigDraft>,
) {
  const drafts = loadOfflineDrafts();
  const idx = drafts.findIndex((d) => d.id === id);
  if (idx < 0) return;

  drafts[idx] = {
    ...drafts[idx],
    ...patch,
    updatedAt: Date.now(),
  };

  saveOfflineDrafts(drafts);
}

export function removeOfflineGigDraft(id: string) {
  const drafts = loadOfflineDrafts().filter((d) => d.id !== id);
  saveOfflineDrafts(drafts);
}

export function countPendingOfflineDrafts() {
  return loadOfflineDrafts().filter(
    (d) =>
      d.status === "pending" ||
      d.status === "failed" ||
      d.status === "needs_review",
  ).length;
}
