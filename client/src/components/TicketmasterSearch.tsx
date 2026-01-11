import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { setGigDraft } from "@/lib/gigDraft";
import { useLocation } from "wouter";

type TMEvent = any;

function getEventName(ev: TMEvent): string {
  return ev?.name ?? "Unknown event";
}

function getVenue(ev: TMEvent): string {
  return ev?._embedded?.venues?.[0]?.name ?? "";
}

function getCity(ev: TMEvent): string {
  return ev?._embedded?.venues?.[0]?.city?.name ?? "";
}

function getLocalDate(ev: TMEvent): string {
  return ev?.dates?.start?.localDate ?? "";
}

function toIsoStart(date: string) {
  return `${date}T00:00:00Z`;
}

function toIsoEnd(date: string) {
  return `${date}T23:59:59Z`;
}

export default function TicketmasterSearch() {
  const [, setLocation] = useLocation();

  const [keyword, setKeyword] = useState("");
  const [city, setCity] = useState("");

  const [mode, setMode] = useState<"any" | "past" | "future" | "range">("any");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const enabled = keyword.trim().length >= 2 || city.trim().length >= 2;

  const params = useMemo(() => {
    const p = new URLSearchParams();
    if (keyword.trim()) p.set("keyword", keyword.trim());
    if (city.trim()) p.set("city", city.trim());
    p.set("size", "20");

    const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD

    if (mode === "future") {
      p.set("startDateTime", toIsoStart(today));
    } else if (mode === "past") {
      p.set("endDateTime", toIsoEnd(today));
    } else if (mode === "range") {
      if (from) p.set("startDateTime", toIsoStart(from));
      if (to) p.set("endDateTime", toIsoEnd(to));
    }

    return p;
  }, [keyword, city, mode, from, to]);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["tmSearch", params.toString()],
    enabled,
    queryFn: async () => {
      const res = await fetch(`/api/tm/events/search?${params.toString()}`);
      if (!res.ok) throw new Error("Ticketmaster search failed");
      return res.json();
    },
  });

  const events: TMEvent[] = data?._embedded?.events ?? [];

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <Card className="p-4">
        <div className="grid gap-3">
          <div style={{ fontWeight: 700 }}>Search Ticketmaster</div>

          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Artist or event (e.g. Arctic Monkeys)"
            className="w-full rounded-md border border-border bg-background px-3 py-2"
          />

          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="City (optional)"
            className="w-full rounded-md border border-border bg-background px-3 py-2"
          />

          {/* FILTER CHIPS (keep as-is) */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {(["any", "future", "past", "range"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-full px-3 py-1 text-sm border ${
                  mode === m
                    ? "bg-primary text-primary-foreground"
                    : "bg-background"
                }`}
              >
                {m === "any"
                  ? "Any"
                  : m === "future"
                    ? "Future"
                    : m === "past"
                      ? "Past"
                      : "Date range"}
              </button>
            ))}
          </div>

          {mode === "range" ? (
            <div style={{ display: "flex", gap: 8 }}>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-3 py-2"
              />
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-3 py-2"
              />
            </div>
          ) : null}

          <div className="text-xs text-muted-foreground">
            Tip: type at least 2 characters in keyword or city to search.
          </div>
        </div>
      </Card>

      <div style={{ display: "grid", gap: 10 }}>
        {isLoading ? (
          <div className="text-muted-foreground">Searching…</div>
        ) : null}

        {isError ? (
          <div className="text-muted-foreground">
            {error instanceof Error
              ? error.message
              : "Search failed. Try again."}
          </div>
        ) : null}

        {!isLoading && enabled && events.length === 0 ? (
          <div className="text-muted-foreground">No Ticketmaster results.</div>
        ) : null}

        {events.map((ev) => {
          const name = getEventName(ev);
          const venue = getVenue(ev);
          const cityName = getCity(ev);
          const date = getLocalDate(ev);

          return (
            <Card key={ev?.id ?? `${name}-${date}`} className="p-4">
              <div style={{ display: "grid", gap: 6 }}>
                <div style={{ fontWeight: 700 }}>{name}</div>
                <div className="text-sm text-muted-foreground">
                  {venue || "Unknown venue"}
                  {cityName ? ` • ${cityName}` : ""}
                  {date ? ` • ${date}` : ""}
                </div>

                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    marginTop: 6,
                    flexWrap: "wrap",
                  }}
                >
                  <Button
                    onClick={() => {
                      console.log("ADD THIS GIG CLICKED");

                      const draft = {
                        artist: name,
                        venue: venue || "Unknown venue",
                        city: cityName || "Unknown city",
                        date: date || "",
                        notes: ev?.url
                          ? `Imported from Ticketmaster\n${ev.url}`
                          : "Imported from Ticketmaster",
                      };

                      console.log("DRAFT TO SAVE:", draft);

                      setGigDraft(draft);

                      console.log(
                        "AFTER SET:",
                        localStorage.getItem("wegig_gig_draft"),
                      );

                      setLocation("/add");
                    }}
                    disabled={!date}
                  >
                    Add this gig
                  </Button>

                  {ev?.url ? (
                    <Button
                      variant="outline"
                      onClick={() => window.open(ev.url, "_blank")}
                    >
                      View on Ticketmaster
                    </Button>
                  ) : null}

                  {!date ? (
                    <div className="text-xs text-muted-foreground">
                      This event is missing a date, so it can’t be imported.
                    </div>
                  ) : null}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
