import { useMemo, useRef, useState, useLayoutEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Music, MapPin, Calendar, ChevronDown, X, Ticket } from "lucide-react";
import AppHeader from "@/components/AppHeader";
import { useLocation } from "wouter";

type Gig = {
  id: string;
  artist: string;
  venue: string;
  city: string;
  date: string; // YYYY-MM-DD
  rating?: number;
  notes?: string;

  // ✅ Additive: support "official tickets" + richer integrations when present
  ticketUrl?: string;
  externalSource?: string;
  externalId?: string;
};

function yearFromDate(date: string) {
  return date && date.length >= 4 ? date.slice(0, 4) : "Unknown";
}

function groupGigsByYear(gigs: Gig[]) {
  const map = new Map<string, Gig[]>();

  for (const gig of gigs) {
    const year = yearFromDate(gig.date);
    const existing = map.get(year);
    if (existing) existing.push(gig);
    else map.set(year, [gig]);
  }

  for (const [, arr] of map.entries()) {
    arr.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  }

  const entries = Array.from(map.entries());
  entries.sort((a, b) => b[0].localeCompare(a[0]));
  return entries;
}

function AnimatedCollapse({
  open,
  children,
}: {
  open: boolean;
  children: React.ReactNode;
}) {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = useState<number>(0);

  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    setHeight(open ? el.scrollHeight : 0);
  }, [open, children]);

  return (
    <div
      style={{ height, overflow: "hidden", transition: "height 220ms ease" }}
      aria-hidden={!open}
    >
      <div ref={innerRef}>{children}</div>
    </div>
  );
}

function safeOpen(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}

function normalizeArtistName(v: unknown) {
  return String(v ?? "").trim();
}

export default function Stats() {
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();

  const { data, isLoading } = useQuery({
    queryKey: ["gigs"],
    queryFn: async () => {
      const res = await fetch("/api/gigs");
      if (!res.ok) throw new Error("Failed to fetch gigs");
      return res.json();
    },
  });

  const gigs: Gig[] = data?.gigs ?? [];

  // Hooks must be called before any early return
  const gigsByYear = useMemo(() => groupGigsByYear(gigs), [gigs]);
  const mostRecentYear = gigsByYear.length > 0 ? gigsByYear[0][0] : null;

  const [openYears, setOpenYears] = useState<Record<string, boolean>>(() =>
    mostRecentYear ? { [mostRecentYear]: true } : {},
  );

  useLayoutEffect(() => {
    if (!mostRecentYear) return;
    setOpenYears((prev) => {
      if (Object.keys(prev).length > 0) return prev;
      return { [mostRecentYear]: true };
    });
  }, [mostRecentYear]);

  const [selectedGig, setSelectedGig] = useState<Gig | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    artist: string;
    venue: string;
    city: string;
    date: string;
  } | null>(null);

  function toggleYear(year: string) {
    setOpenYears((prev) => ({ ...prev, [year]: !prev[year] }));
  }

  function goToArtist(name: string) {
    const a = normalizeArtistName(name);
    if (!a) return;
    setLocation(`/artist/${encodeURIComponent(a)}`);
  }

  async function openOfficialTicketsForGig(g: Gig) {
    // 1) direct URL saved on the gig
    const direct = String((g as any).ticketUrl ?? "").trim();
    if (direct) {
      safeOpen(direct);
      return;
    }

    // 2) Ticketmaster-linked by id
    const src = String((g as any).externalSource ?? "").toLowerCase();
    const extId = String((g as any).externalId ?? "").trim();
    const isTM = src === "ticketmaster" || src === "tm";

    if (isTM && extId) {
      try {
        const res = await fetch(`/api/tm/events/${encodeURIComponent(extId)}`);
        if (!res.ok) throw new Error(`TM lookup failed (${res.status})`);
        const json = await res.json();
        const url = String((json as any)?.url ?? "").trim();
        if (!url) throw new Error("No ticket URL found for this event.");
        safeOpen(url);
        return;
      } catch {
        // fall through to search
      }
    }

    // 3) fallback search
    const q = encodeURIComponent(normalizeArtistName(g.artist));
    safeOpen(`https://www.ticketmaster.co.uk/search?q=${q}`);
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <AppHeader />
        <Screen>Loading stats…</Screen>
      </div>
    );
  }

  if (gigs.length === 0) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <AppHeader />
        <Screen>
          <h2>No stats yet</h2>
          <p style={{ color: "#9ca3af" }}>
            Log your first gig to start building your story.
          </p>
        </Screen>
      </div>
    );
  }

  // Total gigs
  const totalGigs = gigs.length;

  // Top artist
  const artistCount: Record<string, number> = {};
  for (const gig of gigs) {
    artistCount[gig.artist] = (artistCount[gig.artist] || 0) + 1;
  }
  const topArtist = Object.entries(artistCount).sort((a, b) => b[1] - a[1])[0];

  // Top venue
  const venueCount: Record<string, number> = {};
  for (const gig of gigs) {
    venueCount[gig.venue] = (gig.venue ? venueCount[gig.venue] || 0 : 0) + 1;
  }
  const topVenue = Object.entries(venueCount).sort((a, b) => b[1] - a[1])[0];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />

      <Screen>
        {/* HERO */}
        <div style={{ marginBottom: 24 }}>
          <div style={{ fontSize: 14, color: "#9ca3af" }}>Total gigs</div>

          {/* ✅ Single output: "11" (ticket is just an accent) */}
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <div style={{ fontSize: 48, fontWeight: 700 }}>{totalGigs}</div>

            <span
              title="Total gigs"
              aria-label="Total gigs"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                padding: "6px 10px",
                borderRadius: 10,
                border: "1px dashed #262626",
                background: "rgba(255,255,255,0.04)",
                color: "#9ca3af",
                lineHeight: 1,
              }}
            >
              <Ticket size={14} />
            </span>
          </div>
        </div>

        {/* HIGHLIGHTS */}
        <div style={{ display: "grid", gap: 12 }}>
          {topArtist && (
            <StatRow
              icon={Music}
              label="Top artist"
              value={`${topArtist[0]} (${topArtist[1]})`}
              onClick={() => goToArtist(topArtist[0])}
              clickable
            />
          )}

          {topVenue && (
            <StatRow
              icon={MapPin}
              label="Top venue"
              value={`${topVenue[0]} (${topVenue[1]})`}
            />
          )}
        </div>

        {/* YEAR BREAKDOWN */}
        <div style={{ marginTop: 32 }}>
          <h3 style={{ marginBottom: 12 }}>By year</h3>

          <div style={{ borderTop: "1px solid #262626" }}>
            {gigsByYear.map(([year, yearGigs]) => {
              const isOpen = !!openYears[year];

              return (
                <div
                  key={year}
                  style={{
                    borderBottom: "1px solid #262626",
                    padding: "10px 0",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggleYear(year)}
                    aria-expanded={isOpen}
                    style={{
                      width: "100%",
                      background: "transparent",
                      border: "none",
                      padding: 0,
                      color: "white",
                      cursor: "pointer",
                      textAlign: "left",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <Calendar size={16} />
                        <span style={{ fontWeight: 600 }}>{year}</span>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                        }}
                      >
                        <strong style={{ color: "#9ca3af" }}>
                          {yearGigs.length}
                        </strong>

                        <ChevronDown
                          size={18}
                          style={{
                            color: "#9ca3af",
                            transition: "transform 180ms ease",
                            transform: isOpen
                              ? "rotate(180deg)"
                              : "rotate(0deg)",
                          }}
                        />
                      </div>
                    </div>
                  </button>

                  <AnimatedCollapse open={isOpen}>
                    <div
                      style={{
                        marginTop: 10,
                        display: "flex",
                        flexDirection: "column",
                        gap: 10,
                        paddingBottom: 2,
                      }}
                    >
                      {yearGigs.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setSelectedGig(g);
                            setIsEditing(false);
                            setFormError(null);
                            setEditDraft({
                              artist: g.artist,
                              venue: g.venue,
                              city: g.city,
                              date: g.date,
                            });
                          }}
                          style={{
                            textAlign: "left",
                            background: "#111",
                            border: "1px solid #262626",
                            borderRadius: 10,
                            padding: 12,
                            color: "white",
                            cursor: "pointer",
                          }}
                        >
                          {/* ✅ Additive: artist looks clickable and can open Artist Page without breaking modal click */}
                          <div style={{ fontWeight: 700 }}>
                            <span
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                goToArtist(g.artist);
                              }}
                              style={{
                                cursor: "pointer",
                                textDecoration: "underline",
                                textUnderlineOffset: 3,
                              }}
                              title="View artist"
                            >
                              {g.artist}
                            </span>
                          </div>

                          <div style={{ color: "#9ca3af", fontSize: 13 }}>
                            {g.venue} • {g.city} • {g.date}
                          </div>
                        </button>
                      ))}
                    </div>
                  </AnimatedCollapse>
                </div>
              );
            })}
          </div>
        </div>

        {/* MODAL */}
        {selectedGig ? (
          <Modal
            title={isEditing ? "Edit gig" : "Gig details"}
            onClose={() => {
              setSelectedGig(null);
              setIsEditing(false);
              setEditDraft(null);
              setFormError(null);
            }}
          >
            {!isEditing ? (
              <div style={{ display: "grid", gap: 10 }}>
                <DetailRow
                  label="Artist"
                  value={selectedGig.artist}
                  onClickValue={() => goToArtist(selectedGig.artist)}
                />
                <DetailRow label="Venue" value={selectedGig.venue} />
                <DetailRow label="City" value={selectedGig.city} />
                <DetailRow label="Date" value={selectedGig.date} />

                {/* ✅ Additive: Artist + Tickets actions */}
                <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
                  <button
                    type="button"
                    onClick={() => setSelectedGig(null)}
                    style={buttonStyle("#111")}
                  >
                    Close
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const a = normalizeArtistName(selectedGig.artist);
                      if (a) goToArtist(a);
                    }}
                    style={buttonStyle("#0f172a")}
                    title="View artist page"
                  >
                    Artist
                  </button>

                  <button
                    type="button"
                    onClick={() => openOfficialTicketsForGig(selectedGig)}
                    style={buttonStyle("#1f2937")}
                    title="Open official tickets"
                  >
                    Tickets
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setFormError(null);
                      setIsEditing(true);
                    }}
                    style={buttonStyle("#1f2937")}
                  >
                    Edit
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: "grid", gap: 10 }}>
                {formError ? (
                  <div
                    style={{
                      background: "rgba(239,68,68,0.12)",
                      border: "1px solid rgba(239,68,68,0.35)",
                      color: "#fecaca",
                      padding: 10,
                      borderRadius: 10,
                      fontSize: 13,
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {formError}
                  </div>
                ) : null}

                <label style={labelStyle}>Artist</label>
                <input
                  value={editDraft?.artist ?? ""}
                  onChange={(e) =>
                    setEditDraft((d) =>
                      d ? { ...d, artist: e.target.value } : d,
                    )
                  }
                  style={inputStyle}
                />

                <label style={labelStyle}>Venue</label>
                <input
                  value={editDraft?.venue ?? ""}
                  onChange={(e) =>
                    setEditDraft((d) =>
                      d ? { ...d, venue: e.target.value } : d,
                    )
                  }
                  style={inputStyle}
                />

                <label style={labelStyle}>City</label>
                <input
                  value={editDraft?.city ?? ""}
                  onChange={(e) =>
                    setEditDraft((d) =>
                      d ? { ...d, city: e.target.value } : d,
                    )
                  }
                  style={inputStyle}
                />

                <label style={labelStyle}>Date</label>
                <input
                  type="date"
                  value={editDraft?.date ?? ""}
                  onChange={(e) =>
                    setEditDraft((d) =>
                      d ? { ...d, date: e.target.value } : d,
                    )
                  }
                  style={inputStyle}
                />

                <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setFormError(null);
                      setIsEditing(false);
                    }}
                    style={buttonStyle("#111")}
                    disabled={isSaving}
                  >
                    Cancel
                  </button>

                  <button
                    type="button"
                    disabled={isSaving || !editDraft}
                    onClick={async () => {
                      if (!editDraft) return;
                      setIsSaving(true);
                      setFormError(null);

                      try {
                        const res = await fetch(`/api/gigs/${selectedGig.id}`, {
                          method: "PATCH",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify(editDraft),
                        });

                        if (!res.ok) {
                          let message = `Failed to update gig (${res.status})`;
                          try {
                            const json = await res.json();
                            if (typeof json?.message === "string")
                              message = json.message;
                            if (typeof json?.error === "string")
                              message = json.error;
                            if (Array.isArray(json?.details))
                              message = json.details.join("\n");
                          } catch {
                            const text = await res.text().catch(() => "");
                            if (text) message = text;
                          }
                          throw new Error(message);
                        }

                        const updated = (await res.json()) as Gig;

                        queryClient.setQueryData(["gigs"], (old: any) => {
                          const prev = old?.gigs ?? [];
                          const next = prev.map((g: Gig) =>
                            g.id === updated.id ? updated : g,
                          );
                          return {
                            ...(old ?? {}),
                            gigs: next,
                            count: next.length,
                          };
                        });

                        setSelectedGig(updated);
                        setIsEditing(false);
                        setEditDraft({
                          artist: updated.artist,
                          venue: updated.venue,
                          city: updated.city,
                          date: updated.date,
                        });
                        setFormError(null);
                      } catch (e) {
                        console.error(e);
                        setFormError(
                          "Couldn’t save changes.\n\n" +
                            (e instanceof Error ? e.message : "Unknown error"),
                        );
                      } finally {
                        setIsSaving(false);
                      }
                    }}
                    style={buttonStyle("#16a34a")}
                  >
                    {isSaving ? "Saving..." : "Save"}
                  </button>
                </div>
              </div>
            )}
          </Modal>
        ) : null}
      </Screen>
    </div>
  );
}

/* ---------- UI Helpers ---------- */

function Screen({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ padding: 16, paddingTop: 20, color: "white" }}>
      {children}
    </div>
  );
}

function StatRow({
  icon: Icon,
  label,
  value,
  onClick,
  clickable,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  onClick?: () => void;
  clickable?: boolean;
}) {
  return (
    <div
      onClick={clickable ? onClick : undefined}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={
        clickable
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") onClick?.();
            }
          : undefined
      }
      style={{
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: 12,
        borderRadius: 8,
        backgroundColor: "#111",
        border: "1px solid #262626",
        cursor: clickable ? "pointer" : "default",
      }}
      title={clickable ? "View artist" : undefined}
    >
      <Icon size={18} />
      <div>
        <div style={{ fontSize: 12, color: "#9ca3af" }}>{label}</div>
        <div
          style={{
            fontWeight: 600,
            textDecoration: clickable ? "underline" : "none",
            textUnderlineOffset: 3,
          }}
        >
          {value}
        </div>
      </div>
    </div>
  );
}

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.55)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        zIndex: 50,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 520,
          maxHeight: "85vh",
          overflow: "hidden",
          background: "#0b0b0b",
          border: "1px solid #262626",
          borderRadius: 16,
          color: "white",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div
          style={{
            padding: 14,
            borderBottom: "1px solid #262626",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div style={{ fontWeight: 700 }}>{title}</div>
          <button
            type="button"
            onClick={onClose}
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              border: "1px solid #262626",
              background: "#111",
              color: "white",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: 14, overflowY: "auto" }}>{children}</div>
      </div>
    </div>
  );
}

function DetailRow({
  label,
  value,
  onClickValue,
}: {
  label: string;
  value: string;
  onClickValue?: () => void;
}) {
  const clickable = typeof onClickValue === "function";
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        gap: 12,
        padding: "10px 0",
        borderBottom: "1px solid #262626",
      }}
    >
      <div style={{ color: "#9ca3af" }}>{label}</div>
      <div
        style={{
          fontWeight: 700,
          textAlign: "right",
          cursor: clickable ? "pointer" : "default",
          textDecoration: clickable ? "underline" : "none",
          textUnderlineOffset: 3,
        }}
        title={clickable ? "View artist" : undefined}
        onClick={onClickValue}
      >
        {value}
      </div>
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  fontSize: 12,
  color: "#9ca3af",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  marginTop: 6,
  padding: 10,
  borderRadius: 10,
  backgroundColor: "#111",
  border: "1px solid #262626",
  color: "white",
};

function buttonStyle(bg: string): React.CSSProperties {
  return {
    flex: 1,
    padding: 12,
    borderRadius: 10,
    border: "1px solid #262626",
    background: bg,
    color: "white",
    cursor: "pointer",
    fontWeight: 600,
  };
}
