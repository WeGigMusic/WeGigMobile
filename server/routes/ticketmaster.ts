import type { Request, Response } from "express";

const TM_BASE = "https://app.ticketmaster.com/discovery/v2";

function mustGetEnv(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var: ${name}`);
  return v;
}

/* -----------------------------
   Caching + rate-limit safety
----------------------------- */

type CacheEntry<T> = { value: T; expiresAt: number };
const cache = new Map<string, CacheEntry<any>>();

function getCache<T>(key: string): T | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    cache.delete(key);
    return null;
  }
  return hit.value as T;
}

function setCache<T>(key: string, value: T, ttlMs: number) {
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function makeCacheKey(path: string, query: Record<string, any>) {
  const qs = new URLSearchParams();
  Object.keys(query)
    .sort()
    .forEach((k) => {
      const v = query[k];
      if (v === undefined || v === null) return;
      qs.set(k, String(v));
    });
  return `${path}?${qs.toString()}`;
}

// naive token bucket per IP (good enough for MVP)
type Bucket = { tokens: number; lastRefill: number };
const buckets = new Map<string, Bucket>();
const RL_CAP = 20;
const RL_REFILL_MS = 60_000;
const RL_REFILL_AMOUNT = 20;

function rateLimitOk(ip: string) {
  const now = Date.now();
  const b = buckets.get(ip) ?? { tokens: RL_CAP, lastRefill: now };
  const elapsed = now - b.lastRefill;

  if (elapsed > RL_REFILL_MS) {
    const refills = Math.floor(elapsed / RL_REFILL_MS);
    b.tokens = Math.min(RL_CAP, b.tokens + refills * RL_REFILL_AMOUNT);
    b.lastRefill = now;
  }

  if (b.tokens <= 0) {
    buckets.set(ip, b);
    return false;
  }

  b.tokens -= 1;
  buckets.set(ip, b);
  return true;
}

async function tmFetch(url: string) {
  const r = await fetch(url, { headers: { Accept: "application/json" } });
  const text = await r.text().catch(() => "");
  if (!r.ok) {
    return { ok: false as const, status: r.status, text };
  }

  // ✅ small safety: Ticketmaster occasionally returns HTML or empty body
  let json: any = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  return { ok: true as const, status: r.status, json };
}

function getIp(req: Request) {
  return (
    (req.headers["x-forwarded-for"] as string) ||
    req.socket.remoteAddress ||
    "unknown"
  );
}

/* -----------------------------
   /tm/events/search
----------------------------- */

export async function ticketmasterSearchEvents(req: Request, res: Response) {
  try {
    const ip = getIp(req);
    if (!rateLimitOk(ip)) {
      return res
        .status(429)
        .json({ message: "Too many requests. Try again soon." });
    }

    const apikey = mustGetEnv("TICKETMASTER_API_KEY");

    // accept both q and keyword
    const rawKeyword = String(req.query.q ?? req.query.keyword ?? "").trim();
    if (!rawKeyword) {
      return res
        .status(400)
        .json({ message: "Missing query param: q (or keyword)" });
    }

    const size = Math.min(Number(req.query.size ?? 10) || 10, 30);
    const countryCode = String(req.query.countryCode ?? "GB");
    const segmentId = String(req.query.segmentId ?? "KZFzniwnSyZfZ7v7nJ");
    const city = String(req.query.city ?? "").trim();

    // If the keyword is extremely generic, omit it and rely on segmentId=Music.
    // This dramatically reduces empty results for small towns.
    const normalizedKw = rawKeyword.toLowerCase().replace(/\s+/g, " ").trim();
    const omitKeyword =
      normalizedKw === "music" ||
      normalizedKw === "gig" ||
      normalizedKw === "gigs" ||
      normalizedKw === "concert" ||
      normalizedKw === "concerts" ||
      normalizedKw === "live music";

    const keyword = omitKeyword ? "" : rawKeyword;

    async function fetchEvents(cityMaybe: string) {
      const cacheKey = makeCacheKey("/tm/events/search", {
        keyword: keyword || "__NO_KEYWORD__",
        rawKeyword, // include raw to keep different requests distinct
        size,
        countryCode,
        segmentId,
        city: cityMaybe,
      });

      const cached = getCache<any>(cacheKey);
      if (cached) return cached;

      const url = new URL(`${TM_BASE}/events.json`);
      url.searchParams.set("apikey", apikey);
      url.searchParams.set("size", String(size));
      url.searchParams.set("countryCode", countryCode);
      url.searchParams.set("segmentId", segmentId);
      if (cityMaybe) url.searchParams.set("city", cityMaybe);

      // Only send keyword if not omitted
      if (keyword) url.searchParams.set("keyword", keyword);

      const r = await tmFetch(url.toString());
      if (!r.ok) {
        return {
          __error: true as const,
          status: r.status,
          message: "Ticketmaster error",
          details: r.text,
        };
      }

      const json: any = r.json ?? {};

      const events = (json?._embedded?.events ?? []).map((ev: any) => {
        const venue = ev?._embedded?.venues?.[0];
        const start = ev?.dates?.start;
        return {
          ticketmasterId: ev?.id,
          name: ev?.name,
          date: start?.localDate ?? null,
          time: start?.localTime ?? null,
          url: ev?.url ?? null,
          image: ev?.images?.[0]?.url ?? null,
          venue: venue?.name ?? null,
          city: venue?.city?.name ?? null,
          countryCode: venue?.country?.countryCode ?? null,
          attractions: (ev?._embedded?.attractions ?? []).map((a: any) => ({
            id: a?.id,
            name: a?.name,
          })),
        };
      });

      const payload = { events, page: json?.page ?? null };

      setCache(cacheKey, payload, 5 * 60_000);
      return payload;
    }

    // 1) try city if provided
    let payload = await fetchEvents(city);

    // bubble up TM error
    if ((payload as any)?.__error) {
      const err = payload as any;
      return res.status(err.status).json({
        message: err.message,
        details: err.details,
      });
    }

    // 2) if empty and city was provided, retry without city
    if (
      city &&
      Array.isArray((payload as any)?.events) &&
      payload.events.length === 0
    ) {
      payload = await fetchEvents("");
      if ((payload as any)?.__error) {
        const err = payload as any;
        return res.status(err.status).json({
          message: err.message,
          details: err.details,
        });
      }
    }

    return res.json(payload);
  } catch (e: any) {
    return res.status(500).json({ message: e?.message ?? "Server error" });
  }
}

/* -----------------------------
   /tm/venues/search
----------------------------- */

export async function ticketmasterSearchVenues(req: Request, res: Response) {
  try {
    const ip = getIp(req);
    if (!rateLimitOk(ip)) {
      return res
        .status(429)
        .json({ message: "Too many requests. Try again soon." });
    }

    const apikey = mustGetEnv("TICKETMASTER_API_KEY");

    const rawQ = String(req.query.q ?? req.query.keyword ?? "").trim();
    if (!rawQ) return res.json({ venues: [] });

    // ✅ shorthand expansion (fixes the "wemb" case)
    const normalized = rawQ.toLowerCase().replace(/\s+/g, " ").trim();
    const aliasMap: Record<string, string> = {
      wemb: "wembley",
      "ovo wembley": "ovo arena wembley",
      o2: "the o2",
      "o2 arena": "the o2",
    };
    const q = aliasMap[normalized] ?? rawQ;

    const size = Math.min(Number(req.query.size ?? 8) || 8, 20);
    const countryCode = String(req.query.countryCode ?? "GB");
    const city = String(req.query.city ?? "").trim();

    const cacheKey = makeCacheKey("/tm/venues/search", {
      q,
      size,
      countryCode,
      city,
    });
    const cached = getCache<any>(cacheKey);
    if (cached) return res.json(cached);

    async function fetchVenues(keyword: string, cityMaybe: string) {
      const url = new URL(`${TM_BASE}/venues.json`);
      url.searchParams.set("apikey", apikey);
      url.searchParams.set("keyword", keyword);
      url.searchParams.set("size", String(size));
      url.searchParams.set("countryCode", countryCode);
      if (cityMaybe) url.searchParams.set("city", cityMaybe);

      const r = await tmFetch(url.toString());
      if (!r.ok) {
        return {
          ok: false as const,
          status: r.status,
          details: r.text,
          venues: [] as any[],
        };
      }

      const json: any = r.json ?? {};
      const venues =
        (json?._embedded?.venues ?? []).map((v: any) => ({
          id: v?.id,
          name: v?.name,
          city: v?.city?.name ?? null,
          countryCode: v?.country?.countryCode ?? null,
        })) ?? [];

      return { ok: true as const, status: 200, venues };
    }

    // 1) try with city
    let out = await fetchVenues(q, city);

    // 2) if empty and city provided, retry without city (helps London/Wembley mismatches)
    if (out.ok && out.venues.length === 0 && city) {
      out = await fetchVenues(q, "");
    }

    // 3) cache final payload
    if (!out.ok) {
      return res
        .status(out.status)
        .json({ message: "Ticketmaster error", details: out.details });
    }

    const payload = { venues: out.venues };
    setCache(cacheKey, payload, 15 * 60_000);

    return res.json(payload);
  } catch (e: any) {
    return res.status(500).json({ message: e?.message ?? "Server error" });
  }
}

/* -----------------------------
   /tm/events/:id
   (supports GigCard "Tickets" for TM-linked gigs)
----------------------------- */

export async function ticketmasterGetEventById(req: Request, res: Response) {
  try {
    const ip = getIp(req);
    if (!rateLimitOk(ip)) {
      return res
        .status(429)
        .json({ message: "Too many requests. Try again soon." });
    }

    const apikey = mustGetEnv("TICKETMASTER_API_KEY");
    const eventId = String(req.params.id ?? "").trim();
    if (!eventId) return res.status(400).json({ message: "Missing event id" });

    const cacheKey = makeCacheKey("/tm/events/:id", { id: eventId });
    const cached = getCache<any>(cacheKey);
    if (cached) return res.json(cached);

    const url = new URL(
      `${TM_BASE}/events/${encodeURIComponent(eventId)}.json`,
    );
    url.searchParams.set("apikey", apikey);

    const r = await tmFetch(url.toString());
    if (!r.ok) {
      return res.status(r.status).json({
        message: "Ticketmaster error",
        details: r.text,
      });
    }

    const ev: any = r.json ?? {};

    // Keep payload minimal but useful (GigCard only needs url)
    const venue = ev?._embedded?.venues?.[0];
    const start = ev?.dates?.start;

    const payload = {
      ticketmasterId: ev?.id ?? eventId,
      name: ev?.name ?? null,
      url: ev?.url ?? null,
      date: start?.localDate ?? null,
      time: start?.localTime ?? null,
      image: ev?.images?.[0]?.url ?? null,
      venue: venue?.name ?? null,
      city: venue?.city?.name ?? null,
      countryCode: venue?.country?.countryCode ?? null,
    };

    // Cache longer (event id lookups are stable)
    setCache(cacheKey, payload, 60 * 60_000);

    return res.json(payload);
  } catch (e: any) {
    return res.status(500).json({ message: e?.message ?? "Server error" });
  }
}
