import type { Express } from "express";
import { createServer, type Server } from "http";
import type { ApiError } from "./types";
import { fetchWithTimeout, parseResponseSafely } from "./fetch";
import {
  ticketmasterSearchEvents,
  ticketmasterSearchVenues,
  ticketmasterGetEventById,
} from "./routes/ticketmaster";
import { setlistArtistLast } from "./routes/setlist";

const EXTERNAL_API_BASE =
  process.env.EXTERNAL_API_BASE ?? "https://we-gig-api--mrwegig.replit.app";

/* ---------------- Utils ---------------- */

function normalizeGigsPayload(data: any): { count: number; gigs: any[] } {
  if (Array.isArray(data)) return { count: data.length, gigs: data };
  if (data?.gigs && Array.isArray(data.gigs)) {
    return { count: Number(data.count ?? data.gigs.length), gigs: data.gigs };
  }
  return { count: 0, gigs: [] };
}

function buildQueryString(query: Record<string, unknown>) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null) continue;
    qs.set(k, String(v));
  }
  return qs.toString();
}

function proxyErrorMessage(data: unknown, response: Response) {
  return (
    (data as any)?.message ||
    (data as any)?.error ||
    `External API error: ${response.status} ${response.statusText}`
  );
}

/* ---------------- Routes ---------------- */

export async function registerRoutes(app: Express): Promise<Server> {
  /* ---------- GIGS (proxy to external API) ---------- */

  app.get("/api/gigs", async (_req, res) => {
    const r = await fetchWithTimeout(`${EXTERNAL_API_BASE}/gigs`);
    const data = await parseResponseSafely(r);
    if (!r.ok)
      return res.status(r.status).json({
        message: proxyErrorMessage(data, r),
      } satisfies ApiError);
    return res.json(normalizeGigsPayload(data));
  });

  app.post("/api/gigs", async (req, res) => {
    const r = await fetchWithTimeout(`${EXTERNAL_API_BASE}/gigs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(req.body),
    });
    const data = await parseResponseSafely(r);
    if (!r.ok)
      return res.status(r.status).json({
        message: proxyErrorMessage(data, r),
      } satisfies ApiError);
    return res.status(201).json(data);
  });

  app.patch("/api/gigs/:id", async (req, res) => {
    const r = await fetchWithTimeout(
      `${EXTERNAL_API_BASE}/gigs/${req.params.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(req.body),
      },
    );
    const data = await parseResponseSafely(r);
    if (!r.ok)
      return res.status(r.status).json({
        message: proxyErrorMessage(data, r),
      } satisfies ApiError);
    return res.json(data);
  });

  app.delete("/api/gigs/:id", async (req, res) => {
    const r = await fetchWithTimeout(
      `${EXTERNAL_API_BASE}/gigs/${req.params.id}`,
      { method: "DELETE" },
    );
    const data = await parseResponseSafely(r);
    if (!r.ok)
      return res.status(r.status).json({
        message: proxyErrorMessage(data, r),
      } satisfies ApiError);
    return res.json(data);
  });

  /* ---------- TICKETMASTER (LOCAL, not external) ---------- */
  // External API does NOT have /tm/venues/search, so we serve these locally.

  app.get("/api/tm/events/search", ticketmasterSearchEvents);

  // ✅ Local event-by-id (supports GigCard "Tickets" for TM-linked gigs)
  app.get("/api/tm/events/:id", ticketmasterGetEventById);

  // If you ever need to flip back to proxying event-by-id, keep this ready:
  /*
  app.get("/api/tm/events/:id", async (req, res) => {
    const r = await fetchWithTimeout(
      `${EXTERNAL_API_BASE}/tm/events/${req.params.id}`,
    );
    const data = await parseResponseSafely(r);
    if (!r.ok)
      return res.status(r.status).json({
        message: proxyErrorMessage(data, r),
      } satisfies ApiError);
    return res.json(data);
  });
  */

  app.get("/api/tm/venues/search", ticketmasterSearchVenues);

  /* ---------- SETLIST.FM (LOCAL) ---------- */
  app.get("/api/setlist/artist/last", setlistArtistLast);

  /* ---------- MUSICBRAINZ (proxy to external API) ---------- */

  app.get("/api/mb/artists/search", async (req, res) => {
    const qs = buildQueryString(req.query as any);
    const r = await fetchWithTimeout(
      `${EXTERNAL_API_BASE}/mb/artists/search?${qs}`,
    );
    const data = await parseResponseSafely(r);
    if (!r.ok)
      return res.status(r.status).json({
        message: proxyErrorMessage(data, r),
      } satisfies ApiError);
    return res.json(data);
  });

  return createServer(app);
}
