import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Gig } from "@shared/schema";
import { useLocation } from "wouter";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Calendar,
  MapPin,
  Trash2,
  Star,
  MoreHorizontal,
  Pencil,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { getUnlockedBadges, setUnlockedBadges } from "@/lib/badgeStore";
import { getBadgeById, type BadgeId } from "@/lib/badges";
import { HAPTIC } from "@/lib/haptics";

type GigsResponse = { count: number; gigs: Gig[] };

const FIRST_GIG_ID_KEY = "wegig_first_gig_id";
const FAV_EVER_GIG_ID_KEY = "wegig_favourite_ever_gig_id";

function formatDate(dateStr?: string) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-");
  if (!y || !m || !d) return dateStr;

  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];

  return `${d} ${months[Number(m) - 1] ?? m} ${y}`;
}

function unlockBadgeNow(id: BadgeId, toast: (opts: any) => void) {
  const prev = new Set(getUnlockedBadges());
  if (prev.has(id)) return;

  const next = Array.from(new Set([...prev, id])) as BadgeId[];
  setUnlockedBadges(next);

  const b = getBadgeById(id);
  if (b) {
    HAPTIC.milestone();
    toast({
      title: "Badge unlocked",
      description: `${b.emoji} ${b.title} — ${b.description}`,
      duration: 3000,
    });
  }
}

export function GigCard({ gig }: { gig: Gig }) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  // force rerender after LS changes so chips update instantly
  const [lsTick, setLsTick] = useState(0);

  // chip pop animation
  const [pulseFirst, setPulseFirst] = useState(false);
  const [pulseFav, setPulseFav] = useState(false);

  const pinned = useMemo(() => {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    lsTick;
    return {
      firstId: localStorage.getItem(FIRST_GIG_ID_KEY) ?? "",
      favId: localStorage.getItem(FAV_EVER_GIG_ID_KEY) ?? "",
    };
  }, [lsTick]);

  const isFirst = gig.id === pinned.firstId;
  const isFav = gig.id === pinned.favId;

  function setAsFirstGig() {
    localStorage.setItem(FIRST_GIG_ID_KEY, gig.id);
    toast({
      title: "Pinned",
      description: "Set as your First gig.",
      duration: 2000,
    });
    unlockBadgeNow("origin_story", toast);
    setPulseFirst(true);
    window.setTimeout(() => setPulseFirst(false), 650);
    setLsTick((t) => t + 1);
  }

  function setAsFavouriteGig() {
    localStorage.setItem(FAV_EVER_GIG_ID_KEY, gig.id);
    toast({
      title: "Pinned",
      description: "Set as your Favourite ever gig.",
      duration: 2000,
    });
    unlockBadgeNow("that_one_night", toast);
    setPulseFav(true);
    window.setTimeout(() => setPulseFav(false), 650);
    setLsTick((t) => t + 1);
  }

  function clearFirstGig() {
    localStorage.removeItem(FIRST_GIG_ID_KEY);
    toast({
      title: "Cleared",
      description: "First gig unset.",
      duration: 1500,
    });
    setLsTick((t) => t + 1);
  }

  function clearFavouriteGig() {
    localStorage.removeItem(FAV_EVER_GIG_ID_KEY);
    toast({
      title: "Cleared",
      description: "Favourite gig unset.",
      duration: 1500,
    });
    setLsTick((t) => t + 1);
  }

  const deleteGig = useMutation({
    mutationFn: async (gigId: string) => {
      const res = await fetch(`/api/gigs/${gigId}`, { method: "DELETE" });
      if (!res.ok) {
        let msg = `Failed to delete (${res.status})`;
        try {
          const json = await res.json();
          if (typeof (json as any)?.message === "string")
            msg = (json as any).message;
          if (typeof (json as any)?.error === "string")
            msg = (json as any).error;
        } catch {}
        throw new Error(msg);
      }
      return res.json();
    },

    onMutate: async (gigId: string) => {
      await queryClient.cancelQueries({ queryKey: ["gigs"] });
      const previous = queryClient.getQueryData<GigsResponse>(["gigs"]);
      const deletedGig = previous?.gigs?.find((g) => g.id === gigId) ?? null;

      queryClient.setQueryData<GigsResponse>(["gigs"], (old) => {
        const prevGigs = old?.gigs ?? [];
        const nextGigs = prevGigs.filter((g) => g.id !== gigId);
        return {
          ...(old ?? { count: 0, gigs: [] }),
          gigs: nextGigs,
          count: nextGigs.length,
        };
      });

      return { previous, deletedGig };
    },

    onError: (err, _gigId, ctx) => {
      if (ctx?.previous) queryClient.setQueryData(["gigs"], ctx.previous);
      toast({
        title: "Couldn’t delete gig",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    },

    onSuccess: async (_data, _gigId, ctx) => {
      if (!ctx?.deletedGig) {
        toast({ title: "Gig deleted", duration: 5000 });
        return;
      }

      const deleted = ctx.deletedGig;

      toast({
        title: "Gig deleted",
        description: `${deleted.artist} — ${deleted.venue}`,
        duration: 5000,
        action: (
          <Button
            variant="secondary"
            size="sm"
            onClick={async () => {
              queryClient.setQueryData<GigsResponse>(["gigs"], (old) => {
                const prev = old?.gigs ?? [];
                const exists = prev.some((g) => g.id === deleted.id);
                const next = exists ? prev : [deleted, ...prev];
                return {
                  ...(old ?? { count: 0, gigs: [] }),
                  gigs: next,
                  count: next.length,
                };
              });

              try {
                const res = await fetch("/api/gigs", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    artist: deleted.artist,
                    venue: deleted.venue,
                    city: deleted.city,
                    date: deleted.date,
                    rating: (deleted as any).rating ?? undefined,
                    notes: (deleted as any).notes ?? undefined,
                    externalSource:
                      (deleted as any).externalSource ?? undefined,
                    externalId: (deleted as any).externalId ?? undefined,
                    artistMbid: (deleted as any).artistMbid ?? undefined,
                    ticketUrl: (deleted as any).ticketUrl ?? undefined,
                  }),
                });

                if (!res.ok) throw new Error(`Undo failed (${res.status})`);
                const recreated = (await res.json()) as Gig;

                queryClient.setQueryData<GigsResponse>(["gigs"], (old) => {
                  const prev = old?.gigs ?? [];
                  const next = prev.map((g) =>
                    g.id === deleted.id ? recreated : g,
                  );
                  return {
                    ...(old ?? { count: 0, gigs: [] }),
                    gigs: next,
                    count: next.length,
                  };
                });

                toast({
                  title: "Restored",
                  description: "Gig added back to your diary.",
                  duration: 3000,
                });
              } catch {
                toast({
                  title: "Restored locally",
                  description:
                    "Couldn’t sync to server. Refresh may remove it.",
                  variant: "destructive",
                  duration: 4000,
                });
              } finally {
                queryClient.invalidateQueries({ queryKey: ["gigs"] });
              }
            }}
          >
            Undo
          </Button>
        ),
      });
    },

    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["gigs"] });
    },
  });

  const rating = (gig as any).rating as number | undefined;

  const tmEventId =
    (gig as any).externalSource === "Ticketmaster" ||
    (gig as any).externalSource === "ticketmaster"
      ? String((gig as any).externalId ?? "")
      : "";

  async function openOfficialTickets() {
    // 1) If we ever store ticketUrl on the gig, use it directly
    const direct = String((gig as any).ticketUrl ?? "").trim();
    if (direct) {
      window.open(direct, "_blank", "noopener,noreferrer");
      return;
    }

    // 2) If Ticketmaster-linked, ask Ticketmaster for the official URL via our proxy
    if (tmEventId) {
      try {
        const res = await fetch(
          `/api/tm/events/${encodeURIComponent(tmEventId)}`,
        );
        if (!res.ok) throw new Error(`TM lookup failed (${res.status})`);
        const json = await res.json();
        const url = String((json as any)?.url ?? "").trim();
        if (!url) throw new Error("No ticket URL found for this event.");
        window.open(url, "_blank", "noopener,noreferrer");
        return;
      } catch (e) {
        toast({
          title: "Couldn’t open tickets",
          description: e instanceof Error ? e.message : "Try again.",
          variant: "destructive",
        });
        return;
      }
    }

    // 3) Last fallback: Ticketmaster search page (still official enough)
    const q = encodeURIComponent(gig.artist);
    window.open(
      `https://www.ticketmaster.co.uk/search?q=${q}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  return (
    <Card className="p-4 flex items-start justify-between gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          {/* Artist → Artist page */}
          <button
            type="button"
            className="font-semibold truncate text-left hover:underline"
            onClick={() =>
              setLocation(`/artist/${encodeURIComponent(gig.artist)}`)
            }
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setLocation(`/artist/${encodeURIComponent(gig.artist)}`);
              }
            }}
            title="View artist"
            aria-label={`View artist: ${gig.artist}`}
          >
            {gig.artist}
          </button>

          {typeof rating === "number" ? (
            <Badge variant="secondary" className="gap-1">
              <Star className="h-3.5 w-3.5" />
              {rating}/5
            </Badge>
          ) : null}

          {isFirst ? (
            <Badge
              variant="secondary"
              className={pulseFirst ? "scale-[1.06]" : ""}
              style={{ transition: "transform 220ms ease" }}
            >
              First
            </Badge>
          ) : null}

          {isFav ? (
            <Badge
              variant="secondary"
              className={pulseFav ? "scale-[1.06]" : ""}
              style={{ transition: "transform 220ms ease" }}
            >
              Favourite
            </Badge>
          ) : null}
        </div>

        <div className="mt-1 text-sm text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-4 w-4" />
            {gig.venue}
            {gig.city ? ` · ${gig.city}` : ""}
          </span>

          <span className="inline-flex items-center gap-1">
            <Calendar className="h-4 w-4" />
            {formatDate(gig.date)}
          </span>
        </div>

        <div className="mt-2 text-sm text-muted-foreground italic">
          {(gig as any).notes ? (gig as any).notes : "No notes added."}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {/* Tickets (only show when we have TM link OR always if you want) */}
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={openOfficialTickets}
        >
          Tickets
        </Button>

        {/* Actions */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Gig actions"
            >
              <MoreHorizontal className="h-5 w-5" />
            </Button>
          </DropdownMenuTrigger>

          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onClick={() =>
                setLocation(`/add?edit=${encodeURIComponent(gig.id)}`)
              }
            >
              <Pencil className="h-4 w-4 mr-2" />
              Edit
            </DropdownMenuItem>

            <DropdownMenuItem onClick={isFirst ? clearFirstGig : setAsFirstGig}>
              {isFirst ? "Clear First gig" : "Set as First gig"}
            </DropdownMenuItem>

            <DropdownMenuItem
              onClick={isFav ? clearFavouriteGig : setAsFavouriteGig}
            >
              {isFav ? "Clear Favourite ever gig" : "Set as Favourite ever gig"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Delete */}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={deleteGig.isPending}
          onClick={() => {
            const ok = confirm("Delete this gig?");
            if (!ok) return;
            deleteGig.mutate(gig.id);
          }}
          aria-label="Delete gig"
        >
          <Trash2 className="h-5 w-5" />
        </Button>
      </div>
    </Card>
  );
}
