import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  RefreshCw,
  Music2,
  Ticket,
  Plus,
  Compass,
  UserRound,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { GigCard } from "@/components/gig-card";
import type { Gig } from "@shared/schema";
import { Link } from "wouter";
import { useBadgeUnlocks } from "@/hooks/useBadgeUnlocks";

import logo from "@/assets/wegig-main.png";

type GigsResponse = { count: number; gigs: Gig[] };

function isPastYYYYMMDD(dateStr: string) {
  const d = (dateStr ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;

  const today = new Date();
  const todayKey = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  ).getTime();

  const [y, m, dd] = d.split("-").map(Number);
  const gigKey = new Date(y, m - 1, dd).getTime();

  return gigKey < todayKey;
}

export default function Home() {
  const { data, isLoading, isError, error, refetch, isFetching } =
    useQuery<GigsResponse>({
      queryKey: ["gigs"],
      queryFn: async () => {
        const res = await fetch("/api/gigs");
        if (!res.ok) throw new Error("Failed to fetch gigs");
        return res.json();
      },
    });

  const gigs = data?.gigs ?? [];
  useBadgeUnlocks(gigs);

  const gigCountLabel = useMemo(() => {
    const n = gigs.length;
    return `${n} ${n === 1 ? "gig" : "gigs"}`;
  }, [gigs.length]);

  // C) “Did you attend?” reminder: most recent PAST gig missing rating OR notes, not dismissed
  const attendPromptGig = useMemo(() => {
    const sorted = [...gigs].sort((a: any, b: any) => {
      const ad = String((a as any).date ?? "");
      const bd = String((b as any).date ?? "");
      return bd.localeCompare(ad);
    });

    for (const g of sorted) {
      const date = String((g as any).date ?? "");
      if (!isPastYYYYMMDD(date)) continue;

      const rating = (g as any).rating;
      const notes = String((g as any).notes ?? "").trim();
      const missing = !(typeof rating === "number") || !notes;
      if (!missing) continue;

      const id = String((g as any).id ?? "");
      if (!id) continue;

      const dismissKey = `dismissedAttendPrompt_${id}`;
      if (localStorage.getItem(dismissKey) === "1") continue;

      return g as any;
    }

    return null as any;
  }, [gigs]);

  const attendArtistName = String(
    (attendPromptGig as any)?.artist ?? "",
  ).trim();
  const attendArtistHref = attendArtistName
    ? `/artist/${encodeURIComponent(attendArtistName)}`
    : "";

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-50 w-full border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center">
            <Link href="/gigs" aria-label="Go to gigs">
              <img
                src={logo}
                alt="WeGig"
                className="h-12 w-auto cursor-pointer transition-opacity hover:opacity-90 active:opacity-80"
                data-testid="img-logo"
              />
            </Link>
          </div>

          <div className="flex items-center gap-2">
            {isFetching && !isLoading ? (
              <div className="hidden sm:flex items-center gap-2 text-xs text-muted-foreground mr-2">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                Updating…
              </div>
            ) : null}

            {/* ✅ Additive: quick actions in header */}
            <div className="hidden sm:flex items-center gap-2">
              <Link href="/discover">
                <Button variant="secondary" size="sm">
                  <Compass className="h-4 w-4 mr-2" />
                  Discover
                </Button>
              </Link>

              <Button
                variant="outline"
                size="sm"
                onClick={() => refetch()}
                disabled={isFetching}
                aria-label="Refresh gigs"
              >
                <RefreshCw className="h-4 w-4 mr-2" />
                Refresh
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 pb-24">
        <section>
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <div className="flex items-center gap-3">
                <h2
                  className="text-2xl font-semibold font-display"
                  data-testid="heading-gig-history"
                >
                  Your gigs
                </h2>

                <span
                  className="inline-flex items-center gap-2 rounded-md border border-dashed border-border bg-muted/20 px-2.5 py-1 text-xs text-muted-foreground"
                  aria-label={`You have ${gigCountLabel}`}
                  data-testid="badge-gig-count"
                >
                  <Ticket className="h-3.5 w-3.5" />
                  {gigCountLabel}
                </span>
              </div>

              <p className="text-sm text-muted-foreground">
                Your history, ratings, and memories — all in one place.
              </p>
            </div>

            <Link href="/add" className="hidden sm:inline-flex">
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Log a gig
              </Button>
            </Link>
          </div>

          {/* C) Did you attend? reminder banner */}
          {attendPromptGig ? (
            <div className="mb-4">
              <Card className="p-4 border-dashed">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-semibold">
                      Did you attend{" "}
                      <span className="truncate">
                        {String((attendPromptGig as any).artist ?? "")}
                      </span>
                      ?
                    </div>
                    <div className="text-sm text-muted-foreground">
                      Add a quick rating or note while it’s fresh.
                    </div>

                    {/* ✅ Additive: fast path into Artist Page */}
                    {attendArtistHref ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Link href={attendArtistHref}>
                          <Button size="sm" variant="secondary">
                            <UserRound className="h-4 w-4 mr-2" />
                            View artist
                          </Button>
                        </Link>

                        <Link href="/discover">
                          <Button size="sm" variant="outline">
                            <Compass className="h-4 w-4 mr-2" />
                            Discover
                          </Button>
                        </Link>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/add?edit=${encodeURIComponent(
                        String((attendPromptGig as any).id ?? ""),
                      )}`}
                    >
                      <Button size="sm">Rate now</Button>
                    </Link>

                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const id = String((attendPromptGig as any).id ?? "");
                        if (!id) return;
                        localStorage.setItem(
                          `dismissedAttendPrompt_${id}`,
                          "1",
                        );
                        refetch();
                      }}
                    >
                      Dismiss
                    </Button>
                  </div>
                </div>
              </Card>
            </div>
          ) : null}

          {isLoading ? (
            <div className="space-y-4" aria-label="Loading gigs">
              {[1, 2, 3].map((i) => (
                <Card key={i}>
                  <CardHeader>
                    <Skeleton className="h-6 w-3/4" />
                    <Skeleton className="h-4 w-1/2" />
                  </CardHeader>
                  <CardContent>
                    <Skeleton className="h-4 w-full" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : isError ? (
            <Alert variant="destructive" data-testid="alert-error">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Couldn’t load your gigs</AlertTitle>
              <AlertDescription className="space-y-3">
                <p>
                  {error instanceof Error
                    ? error.message
                    : "Unable to connect. Please try again."}
                </p>
                <div className="flex items-center gap-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => refetch()}
                    className="mt-2"
                    data-testid="button-retry"
                  >
                    <RefreshCw className="h-4 w-4 mr-2" />
                    Retry
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Tip: check your connection.
                  </span>
                </div>
              </AlertDescription>
            </Alert>
          ) : gigs.length === 0 ? (
            <Card className="p-12">
              <div className="text-center space-y-4">
                <div className="flex justify-center">
                  <div className="rounded-full bg-primary/10 p-6">
                    <Music2 className="h-12 w-12 text-primary" />
                  </div>
                </div>
                <div>
                  <h3
                    className="text-xl font-semibold mb-2 font-display"
                    data-testid="text-empty-state-title"
                  >
                    Start your gig diary
                  </h3>
                  <p
                    className="text-muted-foreground"
                    data-testid="text-empty-state-message"
                  >
                    Log your first show — then build your stats and memories
                    over time.
                  </p>
                </div>

                <div className="flex justify-center pt-2">
                  <Link href="/add">
                    <Button>
                      <Plus className="h-4 w-4 mr-2" />
                      Log your first gig
                    </Button>
                  </Link>
                </div>
              </div>
            </Card>
          ) : (
            <div className="space-y-4" data-testid="list-gigs">
              {gigs.map((gig) => (
                <GigCard key={gig.id} gig={gig} />
              ))}
            </div>
          )}
        </section>

        {/* Mobile CTA that doesn’t require scrolling */}
        <div className="sm:hidden fixed bottom-20 left-0 right-0 px-4">
          <Link href="/add">
            <Button className="w-full shadow-lg">
              <Plus className="h-4 w-4 mr-2" />
              Log a gig
            </Button>
          </Link>
        </div>
      </main>
    </div>
  );
}
