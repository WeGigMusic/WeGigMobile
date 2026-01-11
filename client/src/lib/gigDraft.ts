export type GigDraft = {
  artist: string;
  venue: string;
  city: string;
  date: string; // YYYY-MM-DD
  notes?: string;
};

const KEY = "wegig_gig_draft";
export const GIG_DRAFT_EVENT = "wegig:gigDraft";

export function setGigDraft(draft: GigDraft) {
  localStorage.setItem(KEY, JSON.stringify(draft));

  // ✅ Same-tab notification so mounted components can react
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(GIG_DRAFT_EVENT));
  }
}

export function peekGigDraft(): GigDraft | null {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as GigDraft;
  } catch {
    return null;
  }
}

export function clearGigDraft() {
  localStorage.removeItem(KEY);
}

export function popGigDraft(): GigDraft | null {
  const draft = peekGigDraft();
  if (draft) clearGigDraft();
  return draft;
}
