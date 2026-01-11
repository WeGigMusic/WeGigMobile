import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  MapPin,
  Music,
  Sparkles,
  Search,
  ExternalLink,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import type { Gig } from "@shared/schema";

import AppHeader from "@/components/AppHeader";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

type GigsResponse = { count: number; gigs: Gig[] };

type DiscoverEvent = {
  id: string;
  ticketmasterId?: string;
  artist: string; // Ticketmaster event "name"
  venue: string;
  city: string;
  date: string; // YYYY-MM-DD
  source?: "Ticketmaster" | "WeGig";
  url?: string | null;
  image?: string | null;
  attractions?: Array<{ id?: string; name?: string }>;
};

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
  page?: any;
};

function useDebouncedValue<T>(value: T, delayMs: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

function getProfileCity(): string {
  return (localStorage.getItem("wegig_city") ?? "").trim();
}

function formatDate(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, (m ?? 1) - 1, d ?? 1);
  return dt.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function norm(s: string) {
  return String(s ?? "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function uniqById(events: DiscoverEvent[]) {
  const seen = new Set<string>();
  const out: DiscoverEvent[] = [];
  for (const e of events) {
    const k = e.ticketmasterId ?? e.id;
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(e);
  }
  return out;
}

function uniqBySignature(events: DiscoverEvent[]) {
  const seen = new Set<string>();
  const out: DiscoverEvent[] = [];
  for (const e of events) {
    const sig = `${norm(e.artist)}|${norm(e.venue)}|${norm(e.city)}|${e.date}`;
    if (seen.has(sig)) continue;
    seen.add(sig);
    out.push(e);
  }
  return out;
}

function daysUntil(dateStr: string) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, (m ?? 1) - 1, d ?? 1);
  const now = new Date();
  const dt0 = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
  const now0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor((dt0.getTime() - now0.getTime()) / (1000 * 60 * 60 * 24));
}

/* ---------------------------------------
   Use Ticketmaster attractions as “real artists”
--------------------------------------- */

function getEventArtists(e: DiscoverEvent): string[] {
  const fromAttractions = (e.attractions ?? [])
    .map((a) => a?.name?.trim())
    .filter(Boolean) as string[];

  if (fromAttractions.length) return fromAttractions;
  return [e.artist].filter(Boolean);
}

/* ---------------------------------------
   Taste index
--------------------------------------- */

type TasteIndex = {
  artistCounts: Map<string, number>;
  venueCounts: Map<string, number>;
  artistAvgRating: Map<string, number>;
};

function buildTasteIndex(gigs: Gig[]): TasteIndex {
  const artistCounts = new Map<string, number>();
  const venueCounts = new Map<string, number>();
  const ratingSum = new Map<string, number>();
  const ratingN = new Map<string, number>();

  for (const g of gigs ?? []) {
    const artist = g.artist?.trim();
    const venue = g.venue?.trim();
    const rating = (g as any).rating;

    if (artist) artistCounts.set(artist, (artistCounts.get(artist) ?? 0) + 1);
    if (venue) venueCounts.set(venue, (venueCounts.get(venue) ?? 0) + 1);

    if (artist && typeof rating === "number") {
      ratingSum.set(artist, (ratingSum.get(artist) ?? 0) + rating);
      ratingN.set(artist, (ratingN.get(artist) ?? 0) + 1);
    }
  }

  const artistAvgRating = new Map<string, number>();
  for (const [artist, sum] of ratingSum.entries()) {
    const n = ratingN.get(artist) ?? 0;
    if (n > 0) artistAvgRating.set(artist, sum / n);
  }

  return { artistCounts, venueCounts, artistAvgRating };
}

/* ---------------------------------------
   Tribute detection
--------------------------------------- */

function isTributeTitle(title: string) {
  const t = norm(title);
  return (
    t.includes("tribute") ||
    t.includes("tribute to") ||
    t.includes("a tribute") ||
    t.includes("tribute band") ||
    t.includes("tribute show") ||
    t.includes("leading tribute") ||
    t.includes("no 1 tribute") ||
    t.includes("no.1 tribute") ||
    t.includes("ultimate ") ||
    t.includes("celebration of") ||
    t.includes("performing the music of") ||
    t.includes("performing songs by") ||
    t.includes("plays the music of") ||
    t.includes("the music of") ||
    t.includes("music of") ||
    t.includes("music by") ||
    t.includes("music by")
  );
}

function hasTributeAttraction(e: DiscoverEvent) {
  return (e.attractions ?? []).some((a) => isTributeTitle(a?.name ?? ""));
}

function isTributeEvent(e: DiscoverEvent) {
  return isTributeTitle(e.artist) || hasTributeAttraction(e);
}

/* ---------------------------------------
   Explainability (NOT for Search)
--------------------------------------- */

type BecauseReason =
  | { kind: "artist"; label: string }
  | { kind: "venue"; label: string }
  | { kind: "soon"; label: string }
  | null;

function getBecauseReason(
  e: DiscoverEvent,
  profileCity: string,
  taste: TasteIndex,
): BecauseReason {
  const evArtists = getEventArtists(e).map(norm);

  // 1) Artist match
  for (const [artist, n] of taste.artistCounts.entries()) {
    const a = norm(artist);
    if (
      n >= 1 &&
      evArtists.some((ea) => ea === a || ea.includes(a) || a.includes(ea))
    ) {
      return { kind: "artist", label: `Because you saw ${artist}` };
    }
  }

  // 2) Venue familiarity
  for (const [venue, n] of taste.venueCounts.entries()) {
    if (norm(e.venue) === norm(venue) && n >= 1) {
      return { kind: "venue", label: `You’ve been to ${venue} before` };
    }
  }

  // 3) City + soonness
  if (profileCity && norm(e.city) === norm(profileCity) && e.date) {
    const d = daysUntil(e.date);
    if (d >= 0 && d <= 7) return { kind: "soon", label: "Happening this week" };
    if (d >= 0 && d <= 30) return { kind: "soon", label: "Coming up soon" };
  }

  return null;
}

/* ---------------------------------------
   Ranking (uses attractions for matching)
--------------------------------------- */

function scoreEvent(e: DiscoverEvent, profileCity: string, taste: TasteIndex) {
  let s = 0;

  if (e.date) s += 2;
  if (e.venue) s += 1;
  if (e.city) s += 1;

  if (profileCity && norm(e.city) === norm(profileCity)) s += 3;

  if (e.date) {
    const d = daysUntil(e.date);
    if (d >= 0 && d <= 30) s += 2;
    if (d >= 0 && d <= 7) s += 1;
    if (d > 180) s -= 1;
  }

  // Artist match using attractions (preferred)
  const evArtists = getEventArtists(e).map(norm);
  for (const [artist, n] of taste.artistCounts.entries()) {
    const a = norm(artist);
    if (evArtists.some((ea) => ea === a || ea.includes(a) || a.includes(ea))) {
      s += 5 + Math.min(4, n);
      const avg = taste.artistAvgRating.get(artist);
      if (avg != null && avg >= 4) s += 1;
      break;
    }
  }

  // Venue familiarity
  for (const [venue, n] of taste.venueCounts.entries()) {
    if (norm(e.venue) === norm(venue)) {
      s += 2 + Math.min(2, n);
      break;
    }
  }

  // Tribute penalty when shown
  if (isTributeEvent(e)) s -= 6;

  return s;
}

/* ---------------------------------------
   Ticketmaster mapping
--------------------------------------- */

function normalizeTmToDiscover(resp: TMEventsResponse): DiscoverEvent[] {
  return (resp?.events ?? [])
    .map((ev) => {
      const id = String(ev.ticketmasterId ?? "");
      if (!id || !ev.date) return null;

      return {
        id,
        ticketmasterId: id,
        artist: ev.name,
        venue: ev.venue ?? "Unknown venue",
        city: ev.city ?? "Unknown city",
        date: ev.date,
        url: ev.url,
        image: ev.image,
        attractions: ev.attractions ?? [],
        source: "Ticketmaster",
      };
    })
    .filter(Boolean) as DiscoverEvent[];
}

function extractRelatedArtistsFromTitle(title: string): string[] {
  const t = (title ?? "").trim();
  if (!t) return [];

  const cleaned = t
    .replace(/\(.*?\)/g, "")
    .replace(/\[.*?\]/g, "")
    .replace(/-.*$/g, "")
    .trim();

  const parts = cleaned.split(
    /\bwith\b|\bfeat\.?\b|\bfeaturing\b|,|&|\+|\bx\b|\/| presents | and /i,
  );

  const candidates = parts
    .map((p) => p.trim())
    .filter((p) => p.length >= 2 && p.length <= 50)
    .filter((p) => !/tour|live|show|tickets?/i.test(p));

  return Array.from(new Set(candidates)).slice(0, 6);
}

/* ---------------------------------------
   Component
--------------------------------------- */

export default function Discover() {
  const [, setLocation] = useLocation();
  const profileCity = getProfileCity();

  // Tributes filtered by default; toggle includes them
  const [includeTributes, setIncludeTributes] = useState<boolean>(() => {
    const v = localStorage.getItem("wegig_include_tributes");
    return v === "true";
  });

  useEffect(() => {
    localStorage.setItem("wegig_include_tributes", String(includeTributes));
  }, [includeTributes]);

  const gigsQuery = useQuery<GigsResponse>({
    queryKey: ["gigs"],
    queryFn: async () => {
      const res = await fetch("/api/gigs");
      if (!res.ok) throw new Error("Failed to fetch gigs");
      return res.json();
    },
    staleTime: 30_000,
  });

  const yourGigs = gigsQuery.data?.gigs ?? [];
  const taste = useMemo(() => buildTasteIndex(yourGigs), [yourGigs]);

  const topArtists = useMemo(() => {
    const counts = new Map<string, number>();
    for (const g of yourGigs) {
      const a = g.artist?.trim();
      if (!a) continue;
      counts.set(a, (counts.get(a) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([artist]) => artist)
      .slice(0, 5);
  }, [yourGigs]);

  const applyFilters = (events: DiscoverEvent[]) => {
    let out = uniqBySignature(uniqById(events));
    if (!includeTributes) out = out.filter((e) => !isTributeEvent(e));
    return out;
  };

  /* ---------------------------------------
     Search (debounced + city fallback)
  --------------------------------------- */

  const [tmQuery, setTmQuery] = useState("");
  const debouncedTmQuery = useDebouncedValue(tmQuery, 500);
  const enabledSearch = debouncedTmQuery.trim().length >= 2;

  const searchQuery = useQuery<{ events: DiscoverEvent[] }>({
    queryKey: [
      "tmSearch",
      debouncedTmQuery.trim(),
      profileCity,
      includeTributes,
    ],
    enabled: enabledSearch,
    queryFn: async () => {
      const q = debouncedTmQuery.trim();

      async function run(city?: string) {
        const params = new URLSearchParams();
        params.set("q", q);
        params.set("size", "20");
        if (city) params.set("city", city);

        const res = await fetch(`/api/tm/events/search?${params.toString()}`);
        if (!res.ok) {
          const text = await res.text().catch(() => "");
          if (res.status === 429) {
            throw new Error(
              "Ticketmaster is rate-limiting. Try again shortly.",
            );
          }
          throw new Error(`Ticketmaster search failed (${res.status}) ${text}`);
        }

        const json = (await res.json()) as TMEventsResponse;
        return normalizeTmToDiscover(json);
      }

      let events = await run(profileCity || undefined);
      if (!events.length && profileCity) events = await run(undefined);

      const filtered = applyFilters(events);

      return {
        events: filtered.sort(
          (a, b) =>
            scoreEvent(b, profileCity, taste) -
            scoreEvent(a, profileCity, taste),
        ),
      };
    },
    staleTime: 60_000,
    retry: (failureCount, err) => {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("rate-limiting")) return false;
      return failureCount < 1;
    },
  });

  const searchedEvents = searchQuery.data?.events ?? [];

  /* ---------------------------------------
     Upcoming near you
  --------------------------------------- */

  const nearYouQuery = useQuery<{ events: DiscoverEvent[] }>({
    queryKey: ["tmNearYou", profileCity, includeTributes],
    enabled: !!profileCity,
    queryFn: async () => {
      const params = new URLSearchParams();
      params.set("size", "12");
      params.set("city", profileCity);
      params.set("q", "music");

      const res = await fetch(`/api/tm/events/search?${params.toString()}`);
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        if (res.status === 429) throw new Error("Ticketmaster rate limit.");
        throw new Error(
          `Failed to load near-you events (${res.status}) ${text}`,
        );
      }

      const json = (await res.json()) as TMEventsResponse;
      const events = applyFilters(normalizeTmToDiscover(json));

      const ranked = events.sort(
        (a, b) =>
          scoreEvent(b, profileCity, taste) - scoreEvent(a, profileCity, taste),
      );

      return { events: ranked.slice(0, 12) };
    },
    staleTime: 5 * 60_000,
    retry: (failureCount, err) => {
      const msg = err instanceof Error ? err.message : "";
      if (msg.toLowerCase().includes("rate limit")) return false;
      return failureCount < 1;
    },
  });

  const upcomingNearYou = nearYouQuery.data?.events ?? [];

  /* ---------------------------------------
     From artists you've seen (with per-artist fallback)
  --------------------------------------- */

  const fromArtistsQuery = useQuery<{ events: DiscoverEvent[] }>({
    queryKey: [
      "tmFromArtists",
      profileCity,
      topArtists.join("|"),
      includeTributes,
    ],
    enabled: topArtists.length > 0,
    queryFn: async () => {
      const all: DiscoverEvent[] = [];

      async function fetchArtist(artist: string, city?: string) {
        const params = new URLSearchParams();
        params.set("q", artist);
        params.set("size", "8");
        if (city) params.set("city", city);

        const res = await fetch(`/api/tm/events/search?${params.toString()}`);
        if (!res.ok) return [];
        const json = (await res.json()) as TMEventsResponse;
        return normalizeTmToDiscover(json);
      }

      for (const artist of topArtists.slice(0, 5)) {
        // try city first
        let chunk = await fetchArtist(artist, profileCity || undefined);
        // fallback global for that artist if empty
        if (!chunk.length && profileCity)
          chunk = await fetchArtist(artist, undefined);
        all.push(...chunk);
      }

      const nearIds = new Set(
        upcomingNearYou.map((e) => e.ticketmasterId ?? e.id),
      );

      const merged = applyFilters(all).filter(
        (e) => !nearIds.has(e.ticketmasterId ?? e.id),
      );

      const ranked = merged.sort(
        (a, b) =>
          scoreEvent(b, profileCity, taste) - scoreEvent(a, profileCity, taste),
      );

      return { events: ranked.slice(0, 12) };
    },
    staleTime: 5 * 60_000,
  });

  const fromArtistsYouveSeen = fromArtistsQuery.data?.events ?? [];

  /* ---------------------------------------
     Similar picks
  --------------------------------------- */

  const similarSeeds = useMemo(() => {
    const seeds: string[] = [];

    // Seeds from near-you event titles and attractions
    for (const e of upcomingNearYou.slice(0, 8)) {
      seeds.push(...extractRelatedArtistsFromTitle(e.artist));
      for (const a of e.attractions ?? []) {
        if (a?.name) seeds.push(a.name);
      }
    }

    // Mix in your top artists too
    for (const a of topArtists) seeds.push(a);

    return Array.from(
      new Set(seeds.map((s) => s.trim()).filter(Boolean)),
    ).slice(0, 6);
  }, [upcomingNearYou, topArtists]);

  const similarQuery = useQuery<{ events: DiscoverEvent[] }>({
    queryKey: [
      "tmSimilar",
      profileCity,
      similarSeeds.join("|"),
      includeTributes,
    ],
    enabled: similarSeeds.length > 0,
    queryFn: async () => {
      const all: DiscoverEvent[] = [];

      for (const seed of similarSeeds.slice(0, 3)) {
        const params = new URLSearchParams();
        params.set("q", seed);
        params.set("size", "8");
        if (profileCity) params.set("city", profileCity);

        const res = await fetch(`/api/tm/events/search?${params.toString()}`);
        if (!res.ok) continue;

        const json = (await res.json()) as TMEventsResponse;
        all.push(...normalizeTmToDiscover(json));
      }

      const already = new Set([
        ...upcomingNearYou.map((e) => e.ticketmasterId ?? e.id),
        ...fromArtistsYouveSeen.map((e) => e.ticketmasterId ?? e.id),
      ]);

      const merged = applyFilters(all).filter(
        (e) => !already.has(e.ticketmasterId ?? e.id),
      );

      const ranked = merged.sort(
        (a, b) =>
          scoreEvent(b, profileCity, taste) - scoreEvent(a, profileCity, taste),
      );

      return { events: ranked.slice(0, 12) };
    },
    staleTime: 5 * 60_000,
  });

  const similarPicks = similarQuery.data?.events ?? [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24">
        <div className="mb-6">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight font-display">
              Discover
            </h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Find your next gig. Search artists, tours, or venues.
            {profileCity ? ` Showing results near ${profileCity}.` : ""}
          </p>
        </div>

        {/* Search + tribute toggle */}
        <div className="mb-8">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="text-xs text-muted-foreground">
              Tribute acts are filtered by default
            </div>
            <button
              className="text-xs text-muted-foreground hover:text-foreground transition"
              onClick={() => setIncludeTributes((v) => !v)}
            >
              {includeTributes ? "Hide tribute acts" : "Include tribute acts"}
            </button>
          </div>

          <div className="flex gap-2">
            <Input
              value={tmQuery}
              onChange={(e) => setTmQuery(e.target.value)}
              placeholder="Search Ticketmaster (e.g. Arctic Monkeys)"
            />
            <Button variant="secondary" disabled>
              <Search className="h-4 w-4" />
            </Button>
          </div>

          {tmQuery.length > 0 && tmQuery.trim().length < 2 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Type at least 2 characters to search.
            </p>
          ) : null}
        </div>

        {enabledSearch ? (
          <Section
            title="Search results"
            subtitle={
              searchQuery.isLoading
                ? "Searching Ticketmaster…"
                : searchQuery.isError
                  ? searchQuery.error instanceof Error
                    ? searchQuery.error.message
                    : "Search failed."
                  : searchedEvents.length
                    ? `Results for “${debouncedTmQuery.trim()}”`
                    : "No results found."
            }
          >
            {searchedEvents.length ? (
              <EventList events={searchedEvents} showReasons={false} />
            ) : null}
          </Section>
        ) : null}

        <Section
          title="Upcoming near you"
          subtitle={
            profileCity
              ? `In and around ${profileCity}`
              : "Set your city in Profile to personalize this."
          }
        >
          {profileCity ? (
            upcomingNearYou.length ? (
              <EventList events={upcomingNearYou} showReasons />
            ) : (
              <EmptyCard text="No upcoming events found near you." />
            )
          ) : (
            <EmptyCard text="Add your city in Profile to see gigs near you." />
          )}
        </Section>

        <Section
          title="From artists you’ve seen"
          subtitle={
            topArtists.length > 0
              ? `Based on: ${topArtists.slice(0, 4).join(", ")}`
              : "Log a few gigs and we’ll tailor this to you."
          }
        >
          {fromArtistsYouveSeen.length ? (
            <EventList events={fromArtistsYouveSeen} showReasons />
          ) : (
            <EmptyCard text="No personalised picks yet." />
          )}
        </Section>

        <Section
          title="Similar picks"
          subtitle={
            similarSeeds.length
              ? `Based on: ${similarSeeds.slice(0, 4).join(", ")}`
              : "More soon."
          }
        >
          {similarPicks.length ? (
            <EventList events={similarPicks} showReasons />
          ) : (
            <EmptyCard text="No similar picks found right now." />
          )}
        </Section>

        <p className="mt-8 text-xs text-muted-foreground">
          Ticketmaster results will keep improving as we refine filters.
        </p>
      </main>
    </div>
  );

  function EventList({
    events,
    showReasons,
  }: {
    events: DiscoverEvent[];
    showReasons: boolean;
  }) {
    return (
      <div className="space-y-3">
        {events.map((ev) => {
          const tribute = isTributeEvent(ev);
          const because = showReasons
            ? getBecauseReason(ev, profileCity, taste)
            : null;

          const showArtistLine =
            (ev.attractions ?? []).some((a) => a?.name) &&
            getEventArtists(ev).length > 0;

          const headliners = getEventArtists(ev);
          const primaryArtist = (headliners[0] ?? ev.artist ?? "").trim();

          return (
            <div
              key={ev.id}
              className="rounded-xl border border-border bg-card p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-base font-semibold flex items-center gap-2">
                    <Music className="h-4 w-4 text-muted-foreground" />

                    {/* ✅ Clickable artist → Artist page */}
                    <button
                      className="truncate text-left hover:underline"
                      title="View artist"
                      onClick={() =>
                        setLocation(
                          `/artist/${encodeURIComponent(primaryArtist)}`,
                        )
                      }
                    >
                      {ev.artist}
                    </button>
                  </div>

                  {/* Optional: show headliner(s) when Ticketmaster provides attractions */}
                  {showArtistLine ? (
                    <div className="mt-1 text-xs text-muted-foreground">
                      {headliners.slice(0, 3).join(" · ")}
                    </div>
                  ) : null}

                  {tribute ? (
                    <div className="mt-1">
                      <span className="inline-flex items-center rounded-md border border-border bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                        Tribute act
                      </span>
                    </div>
                  ) : null}

                  {because ? (
                    <div className="mt-1 text-xs text-muted-foreground">
                      <span className="font-medium">{because.label}</span>
                    </div>
                  ) : null}

                  <div className="mt-1 text-sm text-muted-foreground flex items-center gap-2">
                    <MapPin className="h-4 w-4" />
                    <span className="truncate">
                      {ev.venue} · {ev.city}
                    </span>
                  </div>

                  <div className="mt-1 text-sm text-muted-foreground flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    {formatDate(ev.date)}
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                  {/* ✅ Tickets button if URL exists */}
                  {ev.url ? (
                    <button
                      className="rounded-lg border border-border bg-background px-3 py-2 text-sm hover:bg-muted transition inline-flex items-center gap-2"
                      onClick={() =>
                        window.open(
                          String(ev.url),
                          "_blank",
                          "noopener,noreferrer",
                        )
                      }
                      title="Open official tickets"
                    >
                      <ExternalLink className="h-4 w-4" />
                      Tickets
                    </button>
                  ) : null}

                  {/* ✅ Standardized Add → query params */}
                  <button
                    className="rounded-lg border border-border bg-background px-3 py-2 text-sm hover:bg-muted transition"
                    onClick={() => {
                      const source = ev.source ?? "WeGig";
                      const tmId = String(ev.ticketmasterId ?? "").trim();
                      const url = String(ev.url ?? "").trim();

                      const qs = new URLSearchParams({
                        artist: ev.artist,
                        venue: ev.venue,
                        city: ev.city,
                        date: ev.date,

                        // Keep existing keys…
                        source,
                        ticketmasterId: tmId,
                        ticketUrl: url,

                        // ✅ Add aliases so prefill always works
                        externalSource: source,
                        externalId: tmId,
                        tmEventId: tmId,
                        url,
                      }).toString();

                      setLocation(`/add?${qs}`);
                    }}
                  >
                    Add
                  </button>
                </div>
              </div>

              {ev.source ? (
                <div className="mt-3 text-xs text-muted-foreground">
                  Source: {ev.source}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  }
}

function Section({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mb-8">
      <div className="mb-3">
        <h2 className="text-lg font-semibold">{title}</h2>
        {subtitle ? (
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      {children}
    </div>
  );
}

function EmptyCard({ text }: { text: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
      {text}
    </div>
  );
}
