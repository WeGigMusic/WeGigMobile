import type { Gig } from "@shared/schema";

export type BadgeId =
  | "first_gig"
  | "origin_story"
  | "that_one_night"
  | "regular"
  | "veteran"
  | "venue_hopper"
  | "city_explorer"
  | "superfan"
  | "five_star_night"
  | "critic";

export type Badge = {
  id: BadgeId;
  title: string;
  description: string;
  emoji: string;
  qualifies: (gigs: Gig[]) => boolean;
};

function uniqCount(values: Array<string | null | undefined>) {
  return new Set(
    values.filter((v): v is string => !!v?.trim()).map((v) => v.trim()),
  ).size;
}

function maxCountByKey(gigs: Gig[], key: "artist" | "venue" | "city") {
  const map = new Map<string, number>();
  for (const g of gigs) {
    const k = (g[key] ?? "").trim();
    if (!k) continue;
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  let max = 0;
  for (const v of map.values()) max = Math.max(max, v);
  return max;
}

function ratedCount(gigs: Gig[]) {
  return gigs.filter((g) => typeof (g as any).rating === "number").length;
}

function hasLocal(key: string) {
  try {
    return Boolean(localStorage.getItem(key)?.trim());
  } catch {
    return false;
  }
}

export const BADGES: Badge[] = [
  {
    id: "first_gig",
    title: "First Gig",
    description: "Logged your first concert.",
    emoji: "🎟️",
    qualifies: (gigs) => gigs.length >= 1,
  },

  // ✅ Identity badges now require a logged gig to be pinned (ID stored)
  {
    id: "origin_story",
    title: "Origin Story",
    description: "Marked a gig as your first ever.",
    emoji: "🌱",
    qualifies: () => hasLocal("wegig_first_gig_id"),
  },
  {
    id: "that_one_night",
    title: "That One Night",
    description: "Marked a gig as your favourite ever.",
    emoji: "✨",
    qualifies: () => hasLocal("wegig_favourite_ever_gig_id"),
  },

  {
    id: "regular",
    title: "Regular",
    description: "10 gigs logged. Proper gig-goer.",
    emoji: "🔥",
    qualifies: (gigs) => gigs.length >= 10,
  },
  {
    id: "veteran",
    title: "Veteran",
    description: "20 gigs logged. Certified.",
    emoji: "🏟️",
    qualifies: (gigs) => gigs.length >= 20,
  },
  {
    id: "venue_hopper",
    title: "Venue Hopper",
    description: "5 different venues logged.",
    emoji: "🗺️",
    qualifies: (gigs) => uniqCount(gigs.map((g) => (g as any).venue)) >= 5,
  },
  {
    id: "city_explorer",
    title: "City Explorer",
    description: "3 different cities logged.",
    emoji: "🚆",
    qualifies: (gigs) => uniqCount(gigs.map((g) => (g as any).city)) >= 3,
  },
  {
    id: "superfan",
    title: "Superfan",
    description: "Logged the same artist 3 times.",
    emoji: "⭐",
    qualifies: (gigs) => maxCountByKey(gigs, "artist") >= 3,
  },
  {
    id: "five_star_night",
    title: "Five-Star Night",
    description: "Gave a gig 5 stars.",
    emoji: "🌟",
    qualifies: (gigs) => gigs.some((g) => (g as any).rating === 5),
  },
  {
    id: "critic",
    title: "Critic",
    description: "Rated 10 gigs.",
    emoji: "📝",
    qualifies: (gigs) => ratedCount(gigs) >= 10,
  },
];

export function computeQualifiedBadges(gigs: Gig[]): BadgeId[] {
  return BADGES.filter((b) => b.qualifies(gigs)).map((b) => b.id);
}

export function getBadgeById(id: BadgeId): Badge | undefined {
  return BADGES.find((b) => b.id === id);
}
