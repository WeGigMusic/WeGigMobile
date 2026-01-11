import { useMemo, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useRoute } from "wouter";
import { Calendar, MapPin, ExternalLink, Ticket, Music } from "lucide-react";
import AppHeader from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Gig } from "@shared/schema";

type GigsResponse = { count: number; gigs: Gig[] };

type TMEventsResponse = {
  events: Array<{
    ticketmasterId: string;
    name: string;
    date: string | null;
    time: string | null;
    url: string | null;
    image: string | null;
    venue: string | null;
    city: string | null;
    countryCode: string | null;
    attractions?: Array<{ id?: string; name?: string }>;
  }>;
};

type SetlistLastResponse = {
  setlist: {
    id?: string;
    eventDate?: string; // DD-MM-YYYY
    venue?: { name?: string; city?: { name?: string } };
    artist?: { name?: string; mbid?: string };
    sets?: { set?: Array<{ song?: Array<{ name?: string }> }> };
    url?: string;
  } | null;

  // ✅ additive: your backend may return these; safe if missing
  cached?: boolean;
  attributionText?: string;
  attributionUrl?: string;
  artistName?: string;
  mbid?: string;
};

function getProfileCity(): string {
  return (localStorage.getItem("wegig_city") ?? "").trim();
}

function formatDate(dateStr?: string | null) {
  if (!dateStr) return "";
  const [y, m, d] = String(dateStr).split("-");
  if (!y || !m || !d) return String(dateStr);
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

function safeOpen(url: string) {
  const u = String(url ?? "").trim();
  if (!u) return;
  window.open(u, "_blank", "noopener,noreferrer");
}

function merchKey(artist: string) {
  return `wegig_artist_merch_${artist.toLowerCase()}`;
}

function normalizeArtistKey(s: string) {
  return String(s ?? "")
    .trim()
    .toLowerCase();
}

export default function Artist() {
  const [, setLocation] = useLocation();
  const [match, params] = useRoute("/artist/:name");

  const artistName = match ? decodeURIComponent(params?.name ?? "") : "";

  // ✅ additive: profile city reacts to changes without reload
  const [profileCity, setProfileCity] = useState(() => getProfileCity());
  useEffect(() => {
    const onFocus = () => setProfileCity(getProfileCity());
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  const [merchUrl, setMerchUrl] = useState(
    () => localStorage.getItem(merchKey(artistName)) ?? "",
  );

  // Ensure merch input updates if you navigate between artists without a full remount
  useEffect(() => {
    setMerchUrl(localStorage.getItem(merchKey(artistName)) ?? "");
  }, [artistName]);

  const hasArtist = artistName.trim().length > 0;

  const gigsQuery = useQuery<GigsResponse>({
    queryKey: ["gigs"],
    queryFn: async () => {
      const res = await fetch("/api/gigs");
      if (!res.ok) throw new Error("Failed to fetch gigs");
      return res.json();
    },
    staleTime: 30_000,
  });

  const myGigs = gigsQuery.data?.gigs ?? [];

  const myArtistGigs = useMemo(() => {
    const k = normalizeArtistKey(artistName);
    return myGigs.filter((g) => normalizeArtistKey((g as any).artist) === k);
  }, [myGigs, artistName]);

  const myStats = useMemo(() => {
    const count = myArtistGigs.length;
    const dates = myArtistGigs
      .map((g: any) => String(g.date ?? ""))
      .filter(Boolean)
      .sort();
    const lastSeen = dates.length ? dates[dates.length - 1] : null;
    const ratings = myArtistGigs
      .map((g: any) => (typeof g.rating === "number" ? g.rating : null))
      .filter((x) => x != null) as number[];
    const avgRating = ratings.length
      ? ratings.reduce((a, b) => a + b, 0) / ratings.length
      : null;

    return { count, lastSeen, avgRating };
  }, [myArtistGigs]);

  const nextGigQuery = useQuery({
    queryKey: ["tmArtistNext", artistName, profileCity],
    enabled: hasArtist,
    queryFn: async () => {
      const run = async (city?: string) => {
        const p = new URLSearchParams();
        p.set("q", artistName);
        p.set("size", "12");
        if (city) p.set("city", city);
        const res = await fetch(`/api/tm/events/search?${p.toString()}`);
        if (!res.ok) {
          if (res.status === 429) throw new Error("Ticketmaster rate limit.");
          throw new Error(`Ticketmaster failed (${res.status})`);
        }
        const json = (await res.json()) as TMEventsResponse;
        const events = (json.events ?? []).filter((e) => e?.date);
        events.sort((a, b) => String(a.date).localeCompare(String(b.date)));
        return events;
      };

      let events = await run(profileCity || undefined);
      let expanded = false;
      if (!events.length && profileCity) {
        events = await run(undefined);
        expanded = true;
      }

      return { next: events[0] ?? null, expanded };
    },
    staleTime: 5 * 60_000,
    retry: 0,
  });

  const next = (nextGigQuery.data as any)?.next ?? null;
  const expanded = Boolean((nextGigQuery.data as any)?.expanded);

  const setlistQuery = useQuery<SetlistLastResponse>({
    queryKey: ["setlistLast", artistName],
    enabled: hasArtist,
    queryFn: async () => {
      const p = new URLSearchParams();
      p.set("artist", artistName);
      const res = await fetch(`/api/setlist/artist/last?${p.toString()}`);
      if (!res.ok) return { setlist: null } as SetlistLastResponse;
      return res.json();
    },
    staleTime: 10 * 60_000,
    retry: 0,
  });

  const lastSetlist = setlistQuery.data?.setlist ?? null;

  const tmSearchUrl = useMemo(() => {
    const q = encodeURIComponent(artistName);
    const city = encodeURIComponent(profileCity);
    return profileCity
      ? `https://www.ticketmaster.co.uk/search?q=${q}%20${city}`
      : `https://www.ticketmaster.co.uk/search?q=${q}`;
  }, [artistName, profileCity]);

  if (!artistName) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <AppHeader />
        <main className="max-w-3xl mx-auto px-4 pt-6 pb-24">
          <div className="text-sm text-muted-foreground">Artist not found.</div>
          <Button className="mt-4" onClick={() => setLocation("/gigs")}>
            Back
          </Button>
        </main>
      </div>
    );
  }

  const setlistSongs =
    lastSetlist?.sets?.set?.[0]?.song?.map((s) => s?.name).filter(Boolean) ??
    [];

  const setlistAttributionText =
    (setlistQuery.data as any)?.attributionText ?? "Setlist data © setlist.fm";

  const setlistAttributionUrl =
    String((setlistQuery.data as any)?.attributionUrl ?? "").trim() ||
    String(lastSetlist?.url ?? "").trim() ||
    "";

  const setlistCached = Boolean((setlistQuery.data as any)?.cached);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ✅ If you've pasted the enhanced AppHeader, this shows Back + title.
          If not, AppHeader will just ignore unknown props in TS? (it won't compile).
          So: keep it simple and only pass these if your AppHeader supports them. */}
      {/* If your AppHeader IS updated, replace the line below with:
          <AppHeader href="/gigs" showBack title="Artist" />
      */}
      <AppHeader />

      <main className="max-w-3xl mx-auto px-4 pt-6 pb-24">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Music className="h-5 w-5 text-primary" />
              <h1 className="text-2xl font-bold truncate">{artistName}</h1>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Tickets, your history, and what’s next.
            </p>
          </div>

          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => safeOpen(tmSearchUrl)}>
              <Ticket className="h-4 w-4 mr-2" />
              Tickets
            </Button>

            {/* Phase 1 CTA: log a gig for this artist (even without an event) */}
            <Button
              onClick={() => {
                const qs = new URLSearchParams({
                  artist: artistName,
                }).toString();
                setLocation(`/add?${qs}`);
              }}
            >
              Log a gig
            </Button>
          </div>
        </div>

        {/* Next gig */}
        <div className="mt-6 rounded-xl border border-border bg-card p-4">
          <div className="text-sm font-semibold">Next gig</div>
          <div className="text-xs text-muted-foreground">
            {profileCity
              ? `Near ${profileCity}${expanded ? " (expanded)" : ""}`
              : "Across the UK"}
          </div>

          {nextGigQuery.isLoading ? (
            <div className="mt-3 text-sm text-muted-foreground">
              Looking up upcoming shows…
            </div>
          ) : nextGigQuery.isError ? (
            <div className="mt-3 text-sm text-muted-foreground">
              Couldn’t load Ticketmaster results right now.
              <div className="mt-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => safeOpen(tmSearchUrl)}
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Search Ticketmaster
                </Button>
              </div>
            </div>
          ) : next ? (
            <div className="mt-3">
              <div className="font-medium">{next.name}</div>
              <div className="mt-1 text-sm text-muted-foreground flex items-center gap-2">
                <MapPin className="h-4 w-4" />
                {next.venue ?? "Unknown venue"} · {next.city ?? "Unknown city"}
              </div>
              <div className="mt-1 text-sm text-muted-foreground flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                {formatDate(next.date)}
              </div>

              <div className="mt-3 flex gap-2">
                {next.url ? (
                  <Button
                    variant="secondary"
                    onClick={() => safeOpen(next.url!)}
                  >
                    <ExternalLink className="h-4 w-4 mr-2" />
                    Official tickets
                  </Button>
                ) : null}

                <Button
                  onClick={() => {
                    const qs = new URLSearchParams({
                      artist: next.name ?? artistName,
                      venue: next.venue ?? "",
                      city: next.city ?? "",
                      date: next.date ?? "",
                      source: "Ticketmaster",
                      ticketmasterId: next.ticketmasterId ?? "",
                      // ✅ additive: pass ticket url so AddGig can store it
                      ticketUrl: next.url ?? "",
                    }).toString();
                    setLocation(`/add?${qs}`);
                  }}
                >
                  Log this
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-3 text-sm text-muted-foreground">
              No upcoming shows found right now.
              <div className="mt-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => safeOpen(tmSearchUrl)}
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  Search Ticketmaster
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Your history */}
        <div className="mt-6 rounded-xl border border-border bg-card p-4">
          <div className="text-sm font-semibold">Your history</div>

          {gigsQuery.isLoading ? (
            <div className="mt-3 text-sm text-muted-foreground">
              Loading your gigs…
            </div>
          ) : gigsQuery.isError ? (
            <div className="mt-3 text-sm text-muted-foreground">
              Couldn’t load your gig history.
            </div>
          ) : (
            <>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-lg border border-border bg-background p-3">
                  <div className="text-xs text-muted-foreground">
                    Times seen
                  </div>
                  <div className="text-lg font-semibold">{myStats.count}</div>
                </div>

                <div className="rounded-lg border border-border bg-background p-3">
                  <div className="text-xs text-muted-foreground">Last seen</div>
                  <div className="text-lg font-semibold">
                    {myStats.lastSeen ? formatDate(myStats.lastSeen) : "—"}
                  </div>
                </div>

                <div className="rounded-lg border border-border bg-background p-3">
                  <div className="text-xs text-muted-foreground">
                    Avg rating
                  </div>
                  <div className="text-lg font-semibold">
                    {myStats.avgRating != null
                      ? myStats.avgRating.toFixed(1)
                      : "—"}
                  </div>
                </div>
              </div>

              {/* ✅ additive: quick context line */}
              {myStats.count === 0 ? (
                <div className="mt-3 text-sm text-muted-foreground">
                  You haven’t logged this artist yet.
                </div>
              ) : null}
            </>
          )}
        </div>

        {/* Merch (MVP: manual official link) */}
        <div className="mt-6 rounded-xl border border-border bg-card p-4">
          <div className="text-sm font-semibold">Official merchandise</div>
          <p className="mt-1 text-xs text-muted-foreground">
            MVP approach: paste the official store link (optional).
          </p>

          <div className="mt-3 flex flex-col sm:flex-row gap-2">
            <Input
              value={merchUrl}
              onChange={(e) => setMerchUrl(e.target.value)}
              placeholder="Paste official shop URL (optional)"
            />
            <Button
              variant="secondary"
              onClick={() => {
                const v = merchUrl.trim();
                if (!v) return;
                localStorage.setItem(merchKey(artistName), v);
                safeOpen(v);
              }}
            >
              Open
            </Button>

            <Button
              variant="ghost"
              onClick={() => {
                localStorage.removeItem(merchKey(artistName));
                setMerchUrl("");
              }}
            >
              Clear
            </Button>
          </div>
        </div>

        {/* Last setlist */}
        <div className="mt-6 rounded-xl border border-border bg-card p-4">
          <div className="text-sm font-semibold">Last setlist</div>
          <div className="mt-1 text-xs text-muted-foreground">
            {setlistCached ? "Cached · " : ""}
            {setlistAttributionText}
          </div>

          {setlistQuery.isLoading ? (
            <div className="mt-3 text-sm text-muted-foreground">
              Loading setlist…
            </div>
          ) : lastSetlist ? (
            <div className="mt-3">
              <div className="text-sm text-muted-foreground">
                {lastSetlist?.venue?.name ?? "Unknown venue"}
                {lastSetlist?.venue?.city?.name
                  ? ` · ${lastSetlist.venue.city.name}`
                  : ""}
                {lastSetlist?.eventDate ? ` · ${lastSetlist.eventDate}` : ""}
              </div>

              {setlistSongs.length ? (
                <ol className="mt-3 space-y-1 text-sm">
                  {setlistSongs.slice(0, 12).map((s, i) => (
                    <li key={`${s}-${i}`} className="text-foreground">
                      {i + 1}. {s}
                    </li>
                  ))}
                </ol>
              ) : (
                <div className="mt-3 text-sm text-muted-foreground">
                  Setlist found, but songs weren’t available.
                </div>
              )}

              {setlistAttributionUrl ? (
                <Button
                  className="mt-3"
                  variant="secondary"
                  onClick={() => safeOpen(setlistAttributionUrl)}
                >
                  <ExternalLink className="h-4 w-4 mr-2" />
                  View on setlist.fm
                </Button>
              ) : null}
            </div>
          ) : (
            <div className="mt-3 text-sm text-muted-foreground">
              No setlist found.
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
