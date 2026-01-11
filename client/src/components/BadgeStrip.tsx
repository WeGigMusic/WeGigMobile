import { useEffect, useState } from "react";
import { BADGES } from "@/lib/badges";
import { getUnlockedBadges } from "@/lib/badgeStore";
import { Badge } from "@/components/ui/badge";

export default function BadgeStrip() {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const onStorage = () => setTick((t) => t + 1);
    window.addEventListener("storage", onStorage);

    // also handle same-tab updates by dispatching a custom event if you want later
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // tie to tick so it re-reads localStorage
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  tick;

  const unlocked = new Set(getUnlockedBadges());
  const unlockedBadges = BADGES.filter((b) => unlocked.has(b.id));

  if (unlockedBadges.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-2">
      {unlockedBadges.map((b) => (
        <Badge key={b.id} variant="secondary" className="gap-1">
          <span>{b.emoji}</span>
          <span>{b.title}</span>
        </Badge>
      ))}
    </div>
  );
}
