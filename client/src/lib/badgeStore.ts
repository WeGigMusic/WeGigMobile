import type { BadgeId } from "@/lib/badges";

const UNLOCKED_KEY = "wegig:unlockedBadges";

export function getUnlockedBadges(): BadgeId[] {
  const raw = localStorage.getItem(UNLOCKED_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as BadgeId[];
    return [];
  } catch {
    return [];
  }
}

export function setUnlockedBadges(ids: BadgeId[]) {
  localStorage.setItem(UNLOCKED_KEY, JSON.stringify(Array.from(new Set(ids))));
}
