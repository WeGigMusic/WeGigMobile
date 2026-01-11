import type { Request, Response } from "express";

const SETLIST_BASE = "https://api.setlist.fm/rest/1.0";

function mustGetEnv(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env var: ${name}`);
  return v;
}

/* -----------------------------
   Small cache (memory)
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

function norm(s: string) {
  return String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function getIp(req: Request) {
  const xff = String(req.headers["x-forwarded-for"] ?? "");
  const first = xff.split(",")[0]?.trim();
  return first || req.socket.remoteAddress || "unknown";
}

// simple rate-limit per IP (MVP-safe)
type Bucket = { tokens: number; lastRefill: number };
const buckets = new Map<string, Bucket>();
const RL_CAP = 20;
const RL_REFILL_MS = 60_000;

function rateLimitOk(ip: string) {
  const now = Date.now();
  const b = buckets.get(ip) ?? { tokens: RL_CAP, lastRefill: now };
  const elapsed = now - b.lastRefill;

  if (elapsed > RL_REFILL_MS) {
    const refills = Math.floor(elapsed / RL_REFILL_MS);
    b.tokens = Math.min(RL_CAP, b.tokens + refills * RL_CAP);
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

function safeJsonParse(text: string) {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

async function slFetch(path: string) {
  const apiKey = mustGetEnv("SETLISTFM_API_KEY");

  const r = await fetch(`${SETLIST_BASE}${path}`, {
    headers: {
      Accept: "application/json",
      "x-api-key": apiKey,
    },
  });

  const text = await r.text().catch(() => "");
  if (!r.ok) {
    return { ok: false as const, status: r.status, text };
  }
  return {
    ok: true as const,
    status: r.status,
    json: safeJsonParse(text),
  };
}

function pickBestArtist(artists: any, desiredName: string) {
  const desired = norm(desiredName);
  const arr = Array.isArray(artists) ? artists : artists ? [artists] : [];
  if (!arr.length) return null;

  const exact = arr.find((a) => norm(a?.name) === desired);
  return exact ?? arr[0];
}

/* -----------------------------
   Summary (stable UI shape)
----------------------------- */
type SetlistSummary = {
  eventDate?: string;
  venueName?: string;
  cityName?: string;
  countryCode?: string;
  tourName?: string;
  songs?: string[];
  songCount?: number;
};

function summarizeSetlist(setlist: any | null): SetlistSummary | null {
  if (!setlist) return null;

  const venueName = String(setlist?.venue?.name ?? "").trim() || undefined;
  const cityName = String(setlist?.venue?.city?.name ?? "").trim() || undefined;
  const countryCode =
    String(setlist?.venue?.city?.country?.code ?? "").trim() || undefined;
  const tourName = String(setlist?.tour?.name ?? "").trim() || undefined;
  const eventDate = String(setlist?.eventDate ?? "").trim() || undefined;

  const sets = setlist?.sets?.set;
  const setArr = Array.isArray(sets) ? sets : sets ? [sets] : [];
  const flatSongs: string[] = [];

  for (const s of setArr) {
    const songs = s?.song;
    const songArr = Array.isArray(songs) ? songs : songs ? [songs] : [];
    for (const song of songArr) {
      const name = String(song?.name ?? "").trim();
      if (name) flatSongs.push(name);
    }
  }

  const seen = new Set<string>();
  const deduped = flatSongs.filter((n) =>
    seen.has(n) ? false : (seen.add(n), true),
  );

  return {
    eventDate,
    venueName,
    cityName,
    countryCode,
    tourName,
    songs: deduped.length ? deduped : undefined,
    songCount: deduped.length ? deduped.length : undefined,
  };
}

function buildPayload(params: {
  setlist: any | null;
  cached: boolean;
  artistName?: string;
  mbid?: string;
}) {
  const attributionText = "Setlist data © setlist.fm";
  const attributionUrl = params.setlist?.url
    ? String(params.setlist.url)
    : undefined;

  // Keep existing behavior: always return `{ setlist }`
  // Everything else is additive.
  return {
    setlist: params.setlist ?? null,
    summary: summarizeSetlist(params.setlist ?? null),
    cached: params.cached,
    attributionText,
    attributionUrl,
    artistName: params.artistName,
    mbid: params.mbid,
  };
}

/* ------------------------------------------------------
   GET /api/setlist/artist/last?artist=White%20Lies
   GET /api/setlist/artist/last?mbid=...  (faster, preferred)
   - Best-effort: uses setlist.fm artist search, then fetches latest setlist
------------------------------------------------------ */
export async function setlistArtistLast(req: Request, res: Response) {
  try {
    const ip = getIp(req);
    if (!rateLimitOk(ip)) {
      return res
        .status(429)
        .json({ message: "Too many requests. Try again soon." });
    }

    const mbidRaw = String(req.query.mbid ?? "").trim();
    const artistRaw = String(req.query.artist ?? "").trim();

    if (!mbidRaw && !artistRaw) {
      return res
        .status(400)
        .json({ message: "Missing query param: artist (or mbid)" });
    }

    const artist = artistRaw.trim();
    const mbidFromQuery = mbidRaw.trim();

    const cacheKey = mbidFromQuery
      ? `setlist:last:mbid:${mbidFromQuery}`
      : `setlist:last:artist:${norm(artist)}`;

    // Cache hit
    const cachedHit = getCache<any>(cacheKey);
    if (cachedHit) {
      res.set("Cache-Control", "public, max-age=600"); // 10 min

      // upgrade older cached entries in-flight (no breaking changes)
      const upgraded = {
        ...cachedHit,
        summary:
          cachedHit.summary ?? summarizeSetlist(cachedHit.setlist ?? null),
        cached: true,
      };

      return res.json(upgraded);
    }

    // If mbid is provided, skip search and go straight to setlists
    if (mbidFromQuery) {
      const setlists = await slFetch(
        `/artist/${encodeURIComponent(mbidFromQuery)}/setlists?p=1`,
      );

      if (!setlists.ok) {
        const fallback = getCache<any>(cacheKey);
        if (fallback) {
          res.set("Cache-Control", "public, max-age=600");
          return res.json({ ...fallback, cached: true });
        }

        const payload = buildPayload({
          setlist: null,
          cached: false,
          artistName: artist || undefined,
          mbid: mbidFromQuery,
        });
        setCache(cacheKey, payload, 5 * 60_000);
        return res.json(payload);
      }

      const sjson: any = setlists.json ?? {};
      const list = sjson?.setlist ?? [];
      const last = Array.isArray(list) ? list[0] : list || null;

      const payload = buildPayload({
        setlist: last ?? null,
        cached: false,
        artistName:
          artist || String(last?.artist?.name ?? "").trim() || undefined,
        mbid: mbidFromQuery,
      });

      setCache(cacheKey, payload, 12 * 60 * 60_000); // 12 hours
      res.set("Cache-Control", "public, max-age=300"); // 5 min
      return res.json(payload);
    }

    // 1) search artist -> get mbid
    const artistSearchKey = `setlist:artistSearch:${norm(artist)}`;
    const cachedSearch = getCache<{ mbid?: string; name?: string }>(
      artistSearchKey,
    );

    let mbid = String(cachedSearch?.mbid ?? "").trim();
    let bestName = String(cachedSearch?.name ?? "").trim() || artist;

    if (!mbid) {
      const q = encodeURIComponent(artist);
      const search = await slFetch(
        `/search/artists?artistName=${q}&p=1&sort=relevance`,
      );

      if (!search.ok) {
        const fallback = getCache<any>(cacheKey);
        if (fallback) {
          res.set("Cache-Control", "public, max-age=600");
          return res.json({ ...fallback, cached: true });
        }

        const payload = buildPayload({ setlist: null, cached: false });
        setCache(cacheKey, payload, 5 * 60_000);
        return res.json(payload);
      }

      const json: any = search.json ?? {};
      const artists = json?.artist ?? json?.artists?.artist ?? [];
      const best = pickBestArtist(artists, artist);

      mbid = String(best?.mbid ?? "").trim();
      bestName = String(best?.name ?? "").trim() || artist;

      setCache(
        artistSearchKey,
        { mbid: mbid || undefined, name: bestName || undefined },
        mbid ? 7 * 24 * 60 * 60_000 : 30 * 60_000,
      );
    }

    if (!mbid) {
      const payload = buildPayload({
        setlist: null,
        cached: false,
        artistName: bestName,
        mbid: undefined,
      });
      setCache(cacheKey, payload, 10 * 60_000);
      return res.json(payload);
    }

    // 2) fetch latest setlists for artist
    const setlists = await slFetch(
      `/artist/${encodeURIComponent(mbid)}/setlists?p=1`,
    );

    if (!setlists.ok) {
      const fallback = getCache<any>(cacheKey);
      if (fallback) {
        res.set("Cache-Control", "public, max-age=600");
        return res.json({ ...fallback, cached: true });
      }

      const payload = buildPayload({
        setlist: null,
        cached: false,
        artistName: bestName,
        mbid,
      });
      setCache(cacheKey, payload, 5 * 60_000);
      return res.json(payload);
    }

    const sjson: any = setlists.json ?? {};
    const list = sjson?.setlist ?? [];
    const last = Array.isArray(list) ? list[0] : list || null;

    const payload = buildPayload({
      setlist: last ?? null,
      cached: false,
      artistName: bestName,
      mbid,
    });

    setCache(cacheKey, payload, 12 * 60 * 60_000); // 12 hours
    res.set("Cache-Control", "public, max-age=300"); // 5 min
    return res.json(payload);
  } catch {
    return res.status(200).json(
      buildPayload({
        setlist: null,
        cached: false,
      }),
    );
  }
}
