import { useMemo, useState } from "react";
import type { Gig, InsertGig } from "@shared/schema";
import AddGigForm from "@/components/AddGigForm";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ArrowRight } from "lucide-react";
import AppHeader from "@/components/AppHeader";

function readPrefillFromSearch(search: string): Partial<InsertGig> | undefined {
  const params = new URLSearchParams(search);

  const artist = (params.get("artist") ?? "").trim();
  const venue = (params.get("venue") ?? "").trim();
  const city = (params.get("city") ?? "").trim();
  const date = (params.get("date") ?? "").trim();
  const notes = (params.get("notes") ?? "").trim();

  // ✅ association fields coming from Discover/Ticketmaster
  const source = (
    params.get("source") ??
    params.get("externalSource") ??
    ""
  ).trim();

  // allow a few common aliases to prevent naming drift bugs
  const ticketmasterId = (
    params.get("ticketmasterId") ??
    params.get("tmEventId") ??
    params.get("externalId") ??
    ""
  ).trim();

  // ✅ NEW: ticket URL passed from Discover/Artist pages
  const ticketUrl = (params.get("ticketUrl") ?? params.get("url") ?? "").trim();

  const hasAny = Boolean(
    artist ||
      venue ||
      city ||
      date ||
      notes ||
      source ||
      ticketmasterId ||
      ticketUrl,
  );
  if (!hasAny) return undefined;

  const prefill: Partial<InsertGig> = {
    artist,
    venue,
    city,
    date,
    notes,
  } as any;

  if (ticketUrl) (prefill as any).ticketUrl = ticketUrl;

  // Only set external association when it’s a Ticketmaster import
  // Keep existing behavior, but be tolerant to different casings
  if (
    (source === "Ticketmaster" || source === "ticketmaster") &&
    ticketmasterId
  ) {
    (prefill as any).externalSource = "Ticketmaster";
    (prefill as any).externalId = ticketmasterId;

    // Optional: if notes is blank, add a light import note
    if (!notes) {
      prefill.notes = "Imported from Ticketmaster";
    }
  }

  return prefill;
}

function readEditIdFromSearch(search: string): string {
  const params = new URLSearchParams(search);
  return (params.get("edit") ?? "").trim();
}

export default function AddGig() {
  const search = typeof window !== "undefined" ? window.location.search : "";

  const editId = useMemo(() => readEditIdFromSearch(search), [search]);
  const isEdit = !!editId;

  // Keep your existing prefill behavior, but don’t apply it during edit mode
  const prefill = useMemo(() => {
    if (isEdit) return undefined;
    return readPrefillFromSearch(search);
  }, [isEdit, search]);

  const [lastCreated, setLastCreated] = useState<Gig | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 pb-24 space-y-4">
        <div className="mb-2">
          <h1 className="text-2xl font-bold tracking-tight font-display">
            Log a gig
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Add the essentials now. Add moments later.
          </p>
        </div>

        {lastCreated ? (
          <Card className="border-primary/30 bg-primary/5">
            <CardHeader className="pb-2">
              <div className="text-sm text-muted-foreground">
                Saved:{" "}
                <span className="text-foreground font-medium">
                  {lastCreated.artist}
                </span>{" "}
                — {lastCreated.venue}
              </div>
            </CardHeader>
            <CardContent className="flex items-center justify-end">
              <Link href="/gigs">
                <Button size="sm">
                  View gigs <ArrowRight className="h-4 w-4 ml-2" />
                </Button>
              </Link>
            </CardContent>
          </Card>
        ) : null}

        <AddGigForm
          prefill={prefill as any}
          title={isEdit ? "Edit gig" : "Add gig"}
          sticky={false}
          onCreated={(gig) => setLastCreated(gig)}
          onUpdated={() => {
            // Non-breaking: we keep your existing behavior.
            // If you want, you can show a “Saved” card after updates too.
          }}
        />
      </main>
    </div>
  );
}
