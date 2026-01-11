import { useEffect, useMemo } from "react";
import type { Gig } from "@shared/schema";

import {
  computeQualifiedBadges,
  getBadgeById,
  type BadgeId,
} from "@/lib/badges";
import { getUnlockedBadges, setUnlockedBadges } from "@/lib/badgeStore";
import { HAPTIC } from "@/lib/haptics";
import { useToast } from "@/hooks/use-toast";

export function useBadgeUnlocks(gigs: Gig[]) {
  const { toast } = useToast();

  const qualified = useMemo(() => computeQualifiedBadges(gigs), [gigs]);

  useEffect(() => {
    const prevUnlocked = new Set(getUnlockedBadges());
    const newlyUnlocked: BadgeId[] = [];

    for (const id of qualified) {
      if (!prevUnlocked.has(id)) newlyUnlocked.push(id);
    }

    if (newlyUnlocked.length === 0) return;

    // persist unlocked list
    const next = Array.from(
      new Set([...prevUnlocked, ...newlyUnlocked]),
    ) as BadgeId[];
    setUnlockedBadges(next);

    // feedback (only show one toast per render)
    const first = getBadgeById(newlyUnlocked[0]);
    if (first) {
      if (first.id === "first_gig") HAPTIC.milestone();
      else HAPTIC.success();

      toast({
        title: "Badge unlocked",
        description: `${first.emoji} ${first.title} (${first.id}) — ${first.description}`,
      });
    }
  }, [qualified, toast]);

  return { qualified };
}
