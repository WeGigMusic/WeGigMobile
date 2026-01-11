import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  MapPin,
  Sparkles,
  Star,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { addOfflineGigDraft } from "@/offline/offlineDrafts";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";

import { insertGigSchema, type InsertGig, type Gig } from "@shared/schema";
import { apiRequestJson } from "@/lib/queryClient";

type GigsResponse = { count: number; gigs: Gig[] };

type Props = {
  title?: string;
  sticky?: boolean;
  prefill?: Partial<InsertGig> & {
    externalSource?: string;
    externalId?: string;
    artistMbid?: string;
    ticketUrl?: string;
  };
  onCreated?: (gig: Gig) => void;
  onUpdated?: (gig: Gig) => void;
};

type MbArtist = {
  id: string;
  name: string;
  country?: string;
  disambiguation?: string;
  score?: number;
};
type MbArtistsResponse = { count: number; artists: MbArtist[] };

type TmVenue = {
  id: string;
  name: string;
  city?: string | null;
  countryCode?: string | null;
};
type TmVenueResponse = { venues: TmVenue[] };

function useDebouncedValue<T>(value: T, delayMs: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

function isNetworkishError(err: any) {
  const msg = String(err?.message ?? err ?? "").toLowerCase();
  return (
    msg.includes("failed to fetch") ||
    msg.includes("networkerror") ||
    msg.includes("network error") ||
    msg.includes("load failed") ||
    msg.includes("fetch")
  );
}

function getProfileCity() {
  return (localStorage.getItem("wegig_city") ?? "").trim();
}

function formatArtistSubtitle(a: MbArtist) {
  const bits: string[] = [];
  if (a.country) bits.push(a.country);
  if (a.disambiguation) bits.push(a.disambiguation);
  return bits.join(" · ");
}

function normalizeToYYYYMMDD(v: string) {
  const s = (v ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const slash = s.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (slash) {
    const y = slash[1];
    const m = String(Number(slash[2])).padStart(2, "0");
    const d = String(Number(slash[3])).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return s;
}

function formatYYYYMMDD(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseYYYYMMDD(s: string): Date | undefined {
  const v = (s ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
  const [y, m, d] = v.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d)
    return undefined;
  return dt;
}

function isFutureGig(dateStr: string) {
  const d = dateStr?.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;

  const today = new Date();
  const todayKey = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  ).getTime();

  const [y, m, dd] = d.split("-").map(Number);
  const gigKey = new Date(y, m - 1, dd).getTime();
  return gigKey > todayKey;
}

function normalizeKeyPart(v: string) {
  return (v ?? "").trim().toLowerCase();
}

function decodeSafe(v: string) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

// backend requires externalSource + externalId together
function normalizeExternalAssociation(
  externalSource?: unknown,
  externalId?: unknown,
) {
  const src = typeof externalSource === "string" ? externalSource.trim() : "";
  const id = typeof externalId === "string" ? externalId.trim() : "";
  if (src && id) return { externalSource: src, externalId: id };
  return { externalSource: undefined, externalId: undefined };
}

function getCachedGigs(queryClient: any): Gig[] {
  return queryClient.getQueryData<GigsResponse>(["gigs"])?.gigs ?? [];
}

function isDuplicateGig(
  existing: Gig[],
  next: {
    artist: string;
    venue: string;
    city: string;
    date: string;
    externalSource?: string;
    externalId?: string;
  },
  opts?: { ignoreId?: string },
) {
  const ignoreId = String(opts?.ignoreId ?? "").trim();

  const a = normalizeKeyPart(next.artist);
  const v = normalizeKeyPart(next.venue);
  const c = normalizeKeyPart(next.city);
  const d = (next.date ?? "").trim();

  const src = normalizeKeyPart(next.externalSource ?? "");
  const extId = (next.externalId ?? "").trim();

  return existing.some((g) => {
    const gid = String((g as any).id ?? "");
    if (ignoreId && gid === ignoreId) return false;

    // Strong match: same external association (Ticketmaster import etc.)
    const gSrc = normalizeKeyPart(String((g as any).externalSource ?? ""));
    const gExt = String((g as any).externalId ?? "").trim();

    if (src && extId && gSrc && gExt && src === gSrc && extId === gExt) {
      return true;
    }

    // Normal match: artist+venue+city+date
    const ga = normalizeKeyPart((g as any).artist ?? "");
    const gv = normalizeKeyPart((g as any).venue ?? "");
    const gc = normalizeKeyPart((g as any).city ?? "");
    const gd = String((g as any).date ?? "").trim();

    return ga === a && gv === v && gc === c && gd === d;
  });
}

export default function AddGigForm(props: Props) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const profileCity = getProfileCity();

  const wrapperClass = props.sticky ? "sticky top-24" : "";

  const [editGigId, setEditGigId] = useState<string>("");
  const isEdit = !!editGigId;

  // ✅ store ticket URL without touching zod schema / form fields
  const ticketUrlRef = useRef<string>("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const qs = new URLSearchParams(window.location.search);
    const id = (qs.get("edit") ?? "").trim();
    if (id) setEditGigId(id);
  }, []);

  const title = props.title ?? (isEdit ? "Edit gig" : "Add gig");

  const [selectedRating, setSelectedRating] = useState<number | undefined>();
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [celebrate, setCelebrate] = useState(false);
  const [showRatingForFuture, setShowRatingForFuture] = useState(false);

  // Artist autocomplete
  const [artistInput, setArtistInput] = useState("");
  const debouncedArtist = useDebouncedValue(artistInput.trim(), 350);
  const [isArtistDropdownOpen, setArtistDropdownOpen] = useState(false);
  const artistDropdownRef = useRef<HTMLDivElement | null>(null);

  // Venue autocomplete
  const [venueInput, setVenueInput] = useState("");
  const debouncedVenue = useDebouncedValue(venueInput.trim(), 250);
  const [isVenueDropdownOpen, setVenueDropdownOpen] = useState(false);
  const venueDropdownRef = useRef<HTMLDivElement | null>(null);

  const form = useForm<InsertGig>({
    resolver: zodResolver(insertGigSchema),
    defaultValues: {
      artist: "",
      artistMbid: undefined,
      venue: "",
      city: "",
      date: "",
      rating: undefined,
      notes: "",
      externalSource: undefined,
      externalId: undefined,
    } as any,
  });

  function resetAfterCreate() {
    form.reset({
      artist: "",
      artistMbid: undefined,
      venue: "",
      city: "",
      date: "",
      rating: undefined,
      notes: "",
      externalSource: undefined,
      externalId: undefined,
    } as any);

    ticketUrlRef.current = "";

    setArtistInput("");
    setVenueInput("");
    setArtistDropdownOpen(false);
    setVenueDropdownOpen(false);
    setSelectedRating(undefined);
    setHoverRating(null);
    setShowRatingForFuture(false);
  }

  // Outside click close
  useEffect(() => {
    function onDocMouseDown(e: MouseEvent) {
      const t = e.target as Node;
      if (artistDropdownRef.current && !artistDropdownRef.current.contains(t))
        setArtistDropdownOpen(false);
      if (venueDropdownRef.current && !venueDropdownRef.current.contains(t))
        setVenueDropdownOpen(false);
    }
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  // Prefill from cache for edit (A)
  useEffect(() => {
    if (!isEdit) return;
    const cached = getCachedGigs(queryClient);
    const g = cached.find(
      (x: any) => String((x as any).id ?? "") === editGigId,
    );
    if (!g) return;

    const assoc = normalizeExternalAssociation(
      (g as any).externalSource,
      (g as any).externalId,
    );

    // ✅ pull ticketUrl from cached gig (if present)
    ticketUrlRef.current = String((g as any).ticketUrl ?? "").trim();

    const next: any = {
      artist: (g as any).artist ?? "",
      artistMbid: (g as any).artistMbid ?? undefined,
      venue: (g as any).venue ?? "",
      city: (g as any).city ?? "",
      date: normalizeToYYYYMMDD(String((g as any).date ?? "")),
      rating: (g as any).rating ?? undefined,
      notes: (g as any).notes ?? "",
      ...(assoc as any),
    };

    form.reset({ ...form.getValues(), ...next } as any);

    setArtistInput(next.artist ?? "");
    setVenueInput(next.venue ?? "");
    setSelectedRating(
      typeof next.rating === "number" ? next.rating : undefined,
    );
    setHoverRating(null);
    setShowRatingForFuture(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEdit, editGigId]);

  // Prefill (props) - keep existing behavior
  useEffect(() => {
    const p = props.prefill;
    if (!p) return;

    const assoc = normalizeExternalAssociation(
      (p as any).externalSource,
      (p as any).externalId,
    );

    const hasAny =
      (p.artist ?? "").trim() ||
      (p.venue ?? "").trim() ||
      (p.city ?? "").trim() ||
      (p.date ?? "").trim() ||
      (p.notes ?? "").trim() ||
      String((p as any).artistMbid ?? "").trim() ||
      String(assoc.externalSource ?? "").trim() ||
      String(assoc.externalId ?? "").trim();

    if (!hasAny) return;

    // ✅ accept ticketUrl from prefill without touching schema
    const prefTicketUrl = String((p as any).ticketUrl ?? "").trim();
    if (prefTicketUrl) ticketUrlRef.current = prefTicketUrl;

    form.reset({
      ...form.getValues(),
      artist: p.artist ?? "",
      artistMbid: (p as any).artistMbid || undefined,
      venue: p.venue ?? "",
      city: p.city ?? "",
      date: normalizeToYYYYMMDD(p.date ?? ""),
      notes: p.notes ?? "",
      rating: undefined,
      ...(assoc as any),
    } as any);

    setArtistInput(p.artist ?? "");
    setVenueInput(p.venue ?? "");
    setSelectedRating(undefined);
    setHoverRating(null);
    setShowRatingForFuture(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.prefill]);

  // URL import prefill (when NOT editing) - keep existing behavior
  useEffect(() => {
    if (typeof window === "undefined") return;

    const qs = new URLSearchParams(window.location.search);
    if ((qs.get("edit") ?? "").trim()) return;

    const qArtist = qs.get("artist") ?? "";
    const qVenue = qs.get("venue") ?? "";
    const qCity = qs.get("city") ?? "";
    const qDate = qs.get("date") ?? "";

    // tolerate alias: externalSource vs source
    const qSource = qs.get("source") ?? qs.get("externalSource") ?? "";

    // tolerate alias: ticketmasterId / tmEventId / externalId
    const qExternalId =
      qs.get("externalId") ??
      qs.get("ticketmasterId") ??
      qs.get("tmEventId") ??
      "";

    const qArtistMbid = qs.get("artistMbid") ?? qs.get("mbid") ?? "";

    // ticketUrl from Discover/Artist (extra alias: ticketURL)
    const qTicketUrl =
      qs.get("ticketUrl") ?? qs.get("ticketURL") ?? qs.get("url") ?? "";

    const assoc = normalizeExternalAssociation(
      decodeSafe(qSource),
      decodeSafe(qExternalId),
    );

    const hasAny =
      qArtist.trim() ||
      qVenue.trim() ||
      qCity.trim() ||
      qDate.trim() ||
      qSource.trim() ||
      qExternalId.trim() ||
      qArtistMbid.trim() ||
      qTicketUrl.trim();
    if (!hasAny) return;

    const nextArtist = decodeSafe(qArtist).trim();
    const nextVenue = decodeSafe(qVenue).trim();
    const nextCity = decodeSafe(qCity).trim();
    const nextDate = normalizeToYYYYMMDD(decodeSafe(qDate).trim());
    const nextMbid = decodeSafe(qArtistMbid).trim();

    const nextTicketUrl = decodeSafe(qTicketUrl).trim();
    if (nextTicketUrl) ticketUrlRef.current = nextTicketUrl;

    form.reset({
      ...form.getValues(),
      artist: nextArtist || form.getValues("artist"),
      venue: nextVenue || form.getValues("venue"),
      city: nextCity || form.getValues("city"),
      date: nextDate || form.getValues("date"),
      rating: undefined,
      notes:
        (form.getValues("notes") ?? "").trim() ||
        (qSource.trim() ? `Imported from ${decodeSafe(qSource)}` : ""),
      ...(assoc as any),
      artistMbid: nextMbid || undefined,
    } as any);

    setArtistInput(nextArtist || form.getValues("artist") || "");
    setVenueInput(nextVenue || form.getValues("venue") || "");
    setSelectedRating(undefined);
    setHoverRating(null);
    setShowRatingForFuture(false);

    window.history.replaceState({}, "", window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- MusicBrainz artist suggestions ----
  const shouldSearchArtists = debouncedArtist.length >= 2;

  const artistsQuery = useQuery<MbArtistsResponse>({
    queryKey: ["/api/mb/artists/search", debouncedArtist],
    enabled: shouldSearchArtists,
    queryFn: async () => {
      const url = `/api/mb/artists/search?q=${encodeURIComponent(
        debouncedArtist,
      )}&limit=6`;
      return await apiRequestJson<MbArtistsResponse>("GET", url);
    },
    staleTime: 1000 * 60 * 60,
    retry: false,
  });

  const artistSuggestions = useMemo(() => {
    const list = artistsQuery.data?.artists ?? [];
    return [...list].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
  }, [artistsQuery.data]);

  function pickArtist(a: MbArtist) {
    form.setValue("artist", a.name, {
      shouldValidate: true,
      shouldDirty: true,
    });
    form.setValue("artistMbid", a.id, {
      shouldValidate: true,
      shouldDirty: true,
    });
    setArtistInput(a.name);
    setArtistDropdownOpen(false);
  }

  function clearArtistMbid() {
    form.setValue("artistMbid", undefined, { shouldDirty: true });
  }

  // ---- Ticketmaster venue suggestions ----
  const shouldSearchVenues = debouncedVenue.trim().length >= 3;

  const venuesQuery = useQuery<TmVenueResponse>({
    queryKey: ["/api/tm/venues/search", debouncedVenue, profileCity],
    enabled: shouldSearchVenues,
    staleTime: 1000 * 60 * 30,
    retry: false,
    queryFn: async () => {
      const q = debouncedVenue.trim();
      const params = new URLSearchParams();
      params.set("q", q);
      params.set("size", "8");
      if (profileCity?.trim()) params.set("city", profileCity.trim());

      return await apiRequestJson<TmVenueResponse>(
        "GET",
        `/api/tm/venues/search?${params.toString()}`,
      );
    },
  });

  const venueSuggestions = useMemo(() => {
    const list = venuesQuery.data?.venues ?? [];
    const q = debouncedVenue.toLowerCase();
    return [...list].sort((a, b) => {
      const an = (a.name ?? "").toLowerCase();
      const bn = (b.name ?? "").toLowerCase();
      const as = an.startsWith(q) ? 2 : an.includes(q) ? 1 : 0;
      const bs = bn.startsWith(q) ? 2 : bn.includes(q) ? 1 : 0;
      return bs - as;
    });
  }, [venuesQuery.data, debouncedVenue]);

  function pickVenue(v: TmVenue) {
    form.setValue("venue", v.name, { shouldValidate: true, shouldDirty: true });
    if (v.city) {
      form.setValue("city", String(v.city), {
        shouldValidate: true,
        shouldDirty: true,
      });
    }
    setVenueInput(v.name);
    setVenueDropdownOpen(false);
  }

  const dateValue = form.watch("date") ?? "";
  const future = isFutureGig(String(dateValue));
  useEffect(() => {
    if (future) setShowRatingForFuture(false);
  }, [future]);

  // Mutations: create + update
  const createGigMutation = useMutation({
    mutationFn: (data: InsertGig) =>
      apiRequestJson<Gig>("POST", "/api/gigs", data),
    onSuccess: (createdGig) => {
      queryClient.setQueryData<GigsResponse>(["gigs"], (old) => {
        const prev = old ?? { count: 0, gigs: [] };
        return { count: prev.count + 1, gigs: [createdGig, ...prev.gigs] };
      });

      resetAfterCreate();

      setCelebrate(true);
      window.setTimeout(() => setCelebrate(false), 1200);

      props.onCreated?.(createdGig);

      toast({
        title: future ? "Saved" : "Gig added!",
        description: future
          ? "Saved this future gig — rate it after you go."
          : "Your concert has been logged successfully.",
      });
    },
    onError: (err: any, variables: InsertGig) => {
      const offlineNow = typeof navigator !== "undefined" && !navigator.onLine;

      // If the request fails due to connectivity (or we're offline), queue it.
      if (variables && (offlineNow || isNetworkishError(err))) {
        addOfflineGigDraft(variables);
        resetAfterCreate();

        toast({
          title: "Saved offline",
          description:
            "No signal right now — we saved this gig and will upload it automatically when you're back online.",
        });
        return;
      }

      const details = Array.isArray(err?.details)
        ? err.details.join("\n")
        : undefined;
      toast({
        title: "Error",
        description:
          details || err?.message || "Failed to add gig. Please try again.",
        variant: "destructive",
      });
    },
  });

  const updateGigMutation = useMutation({
    mutationFn: async (data: InsertGig) => {
      if (!editGigId) throw new Error("Missing edit gig id");
      return await apiRequestJson<Gig>(
        "PATCH",
        `/api/gigs/${encodeURIComponent(editGigId)}`,
        data,
      );
    },
    onSuccess: (updatedGig) => {
      queryClient.setQueryData<GigsResponse>(["gigs"], (old) => {
        const prev = old ?? { count: 0, gigs: [] };
        const nextGigs = (prev.gigs ?? []).map((g) =>
          String((g as any).id ?? "") === String((updatedGig as any).id ?? "")
            ? updatedGig
            : g,
        );
        return { count: nextGigs.length, gigs: nextGigs };
      });

      props.onUpdated?.(updatedGig);

      setCelebrate(true);
      window.setTimeout(() => setCelebrate(false), 900);

      toast({
        title: "Updated",
        description: "Your gig changes have been saved.",
      });

      try {
        const url = new URL(window.location.href);
        url.searchParams.delete("edit");
        window.history.replaceState({}, "", url.pathname + url.search);
      } catch {}

      setEditGigId("");

      // ✅ tiny safety: prevent a stale ticketUrl carrying into a fresh add
      ticketUrlRef.current = "";
    },
    onError: (err: any) => {
      const details = Array.isArray(err?.details)
        ? err.details.join("\n")
        : undefined;
      toast({
        title: "Couldn’t update",
        description:
          details || err?.message || "Failed to update gig. Please try again.",
        variant: "destructive",
      });
    },
  });

  const isSaving = createGigMutation.isPending || updateGigMutation.isPending;

  // Submit + dedupe
  const onSubmit = (data: InsertGig) => {
    const normalizedDate = normalizeToYYYYMMDD(
      String((data as any).date ?? ""),
    );
    const assoc = normalizeExternalAssociation(
      (data as any).externalSource,
      (data as any).externalId,
    );

    const payload: InsertGig = {
      ...(data as any),
      date: normalizedDate,
      notes: (data.notes ?? "").trim() || undefined,
      rating: data.rating ?? undefined,
      ...(assoc as any),
    };

    // include ticketUrl without touching schema/validation
    (payload as any).ticketUrl = ticketUrlRef.current.trim() || undefined;

    const cached = getCachedGigs(queryClient);

    const dup = isDuplicateGig(
      cached as any,
      {
        artist: String((payload as any).artist ?? ""),
        venue: String((payload as any).venue ?? ""),
        city: String((payload as any).city ?? ""),
        date: String((payload as any).date ?? ""),
        externalSource: String((payload as any).externalSource ?? ""),
        externalId: String((payload as any).externalId ?? ""),
      },
      isEdit ? { ignoreId: editGigId } : undefined,
    );

    if (dup) {
      toast({
        title: "Duplicate gig",
        description:
          "Looks like you already logged this gig (same artist, venue, city, date — or same external import).",
        variant: "destructive",
      });
      return;
    }

    // Edit flow: online-only (minimal scope)
    if (isEdit) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        toast({
          title: "Offline",
          description:
            "Editing a gig requires connection. Try again when you're online.",
          variant: "destructive",
        });
        return;
      }
      updateGigMutation.mutate(payload);
      return;
    }

    // Create flow: offline-first
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      addOfflineGigDraft(payload);
      resetAfterCreate();
      toast({
        title: "Saved offline",
        description:
          "We saved this gig on your device. It will upload automatically when you're back online.",
      });
      return;
    }

    createGigMutation.mutate(payload);
  };

  // Keyboard submit: Cmd/Ctrl+Enter inside textarea submits
  function onFormKeyDown(e: React.KeyboardEvent<HTMLFormElement>) {
    const target = e.target as HTMLElement | null;
    const isTextarea = target?.tagName?.toLowerCase() === "textarea";
    if (isTextarea && e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      form.handleSubmit(onSubmit)();
    }
  }

  return (
    <Card className={wrapperClass}>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle className="font-display">{title}</CardTitle>
        {celebrate ? (
          <div className="flex items-center gap-2 text-sm text-primary">
            <Sparkles className="h-4 w-4" />
            <span className="font-medium">Nice.</span>
          </div>
        ) : null}
      </CardHeader>

      <CardContent>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            onKeyDown={onFormKeyDown}
            className="space-y-4"
          >
            {/* Artist */}
            <FormField
              control={form.control}
              name="artist"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Artist *</FormLabel>
                  <FormControl>
                    <div className="relative" ref={artistDropdownRef}>
                      <Input
                        placeholder="e.g., Coldplay"
                        value={artistInput}
                        onChange={(e) => {
                          const v = e.target.value;
                          setArtistInput(v);
                          field.onChange(v);
                          clearArtistMbid();
                          if (v.trim().length >= 2) setArtistDropdownOpen(true);
                          else setArtistDropdownOpen(false);
                        }}
                        onFocus={() => {
                          if (artistInput.trim().length >= 2)
                            setArtistDropdownOpen(true);
                        }}
                        autoComplete="off"
                      />

                      {isArtistDropdownOpen && shouldSearchArtists ? (
                        <div className="absolute z-50 mt-2 w-full overflow-hidden rounded-lg border bg-background shadow-lg">
                          {artistsQuery.isLoading ? (
                            <div className="p-3 text-sm text-muted-foreground">
                              Searching…
                            </div>
                          ) : artistsQuery.isError ? (
                            <div className="p-3 text-sm text-muted-foreground">
                              Couldn’t load suggestions.
                            </div>
                          ) : artistSuggestions.length === 0 ? (
                            <div className="p-3 text-sm text-muted-foreground">
                              No matches.
                            </div>
                          ) : (
                            <ul className="max-h-64 overflow-auto">
                              {artistSuggestions.map((a) => {
                                const subtitle = formatArtistSubtitle(a);
                                const selectedMbid = (form.getValues() as any)
                                  .artistMbid;
                                const isSelected = selectedMbid === a.id;

                                return (
                                  <li key={a.id}>
                                    <button
                                      type="button"
                                      className="flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-muted"
                                      onClick={() => pickArtist(a)}
                                    >
                                      <span className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground">
                                        {isSelected ? (
                                          <Check className="h-4 w-4 text-primary" />
                                        ) : null}
                                      </span>

                                      <span className="min-w-0">
                                        <div className="truncate text-sm font-medium">
                                          {a.name}
                                        </div>
                                        {subtitle ? (
                                          <div className="truncate text-xs text-muted-foreground">
                                            {subtitle}
                                          </div>
                                        ) : null}
                                      </span>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                        </div>
                      ) : null}
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="artistMbid"
              render={() => <div className="hidden" />}
            />

            {/* Venue */}
            <FormField
              control={form.control}
              name="venue"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Venue *</FormLabel>
                  <FormControl>
                    <div className="relative" ref={venueDropdownRef}>
                      <Input
                        placeholder="e.g., Wembley Stadium"
                        value={venueInput}
                        onChange={(e) => {
                          const v = e.target.value;
                          setVenueInput(v);
                          field.onChange(v);
                          if (v.trim().length >= 2) setVenueDropdownOpen(true);
                          else setVenueDropdownOpen(false);
                        }}
                        onFocus={() => {
                          if (venueInput.trim().length >= 2)
                            setVenueDropdownOpen(true);
                        }}
                        autoComplete="off"
                      />

                      {isVenueDropdownOpen && shouldSearchVenues ? (
                        <div className="absolute z-50 mt-2 w-full overflow-hidden rounded-lg border bg-background shadow-lg">
                          {venuesQuery.isLoading ? (
                            <div className="p-3 text-sm text-muted-foreground">
                              Searching venues…
                            </div>
                          ) : venuesQuery.isError ? (
                            <div className="p-3 text-sm text-muted-foreground">
                              Couldn’t load venues. Try a longer name.
                            </div>
                          ) : venueSuggestions.length === 0 ? (
                            <div className="p-3 text-sm text-muted-foreground">
                              No matches.
                            </div>
                          ) : (
                            <ul className="max-h-64 overflow-auto">
                              {venueSuggestions.map((v) => (
                                <li key={v.id}>
                                  <button
                                    type="button"
                                    className="flex w-full items-start gap-2 px-3 py-2 text-left hover:bg-muted"
                                    onClick={() => pickVenue(v)}
                                  >
                                    <span className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground">
                                      <MapPin className="h-4 w-4" />
                                    </span>

                                    <span className="min-w-0">
                                      <div className="truncate text-sm font-medium">
                                        {v.name}
                                      </div>
                                      <div className="truncate text-xs text-muted-foreground">
                                        {[v.city, v.countryCode]
                                          .filter(Boolean)
                                          .join(" · ")}
                                      </div>
                                    </span>
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ) : null}
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* City */}
            <FormField
              control={form.control}
              name="city"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>City *</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., London" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Date */}
            <FormField
              control={form.control}
              name="date"
              render={({ field }) => {
                const value = String(field.value ?? "");
                const selectedDate = parseYYYYMMDD(value);
                return (
                  <FormItem>
                    <FormLabel>Date *</FormLabel>
                    <FormControl>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full justify-start text-left font-normal"
                          >
                            <CalendarIcon className="mr-2 h-4 w-4" />
                            {selectedDate ? (
                              <span>{value}</span>
                            ) : (
                              <span className="text-muted-foreground">
                                Pick a date
                              </span>
                            )}
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-auto p-0" align="start">
                          <Calendar
                            mode="single"
                            selected={selectedDate}
                            onSelect={(d) => {
                              if (!d) return;
                              field.onChange(formatYYYYMMDD(d));
                            }}
                            initialFocus
                          />
                        </PopoverContent>
                      </Popover>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                );
              }}
            />

            {/* Future gig */}
            {future ? (
              <Alert>
                <CheckCircle2 className="h-4 w-4" />
                <AlertTitle>Future gig</AlertTitle>
                <AlertDescription>
                  Save it now and rate it after you go.
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setShowRatingForFuture((v) => !v)}
                    >
                      {showRatingForFuture ? "Hide rating" : "Add rating now"}
                    </Button>
                    {selectedRating != null ? (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setSelectedRating(undefined);
                          setHoverRating(null);
                          form.setValue("rating", undefined as any, {
                            shouldDirty: true,
                          });
                        }}
                      >
                        Clear rating
                      </Button>
                    ) : null}
                  </div>
                </AlertDescription>
              </Alert>
            ) : null}

            {/* Rating */}
            {!future || showRatingForFuture ? (
              <FormField
                control={form.control}
                name="rating"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Rating (optional)</FormLabel>
                    <FormControl>
                      <div
                        className="flex items-center gap-2"
                        onMouseLeave={() => setHoverRating(null)}
                      >
                        {[1, 2, 3, 4, 5].map((n) => {
                          const activeRating =
                            hoverRating != null ? hoverRating : selectedRating;

                          const isFilled =
                            activeRating != null && n <= activeRating;

                          return (
                            <button
                              key={n}
                              type="button"
                              className={`rounded-md p-2 transition-colors ${
                                isFilled
                                  ? "bg-primary text-primary-foreground"
                                  : "bg-muted text-muted-foreground hover:bg-muted/80"
                              }`}
                              onMouseEnter={() => setHoverRating(n)}
                              onClick={() => {
                                const next =
                                  selectedRating === n ? undefined : n;
                                setSelectedRating(next);
                                field.onChange(next);
                              }}
                              aria-label={`Rate ${n}`}
                            >
                              <Star
                                className="h-4 w-4 transition-all"
                                fill={isFilled ? "currentColor" : "none"}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            ) : null}

            {/* Notes */}
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes (optional)</FormLabel>
                  <FormControl>
                    <Textarea placeholder="What do you remember?" {...field} />
                  </FormControl>
                  <FormMessage />
                  <div className="text-xs text-muted-foreground">
                    Tip: Ctrl/Cmd + Enter to save.
                  </div>
                </FormItem>
              )}
            />

            {/* Hidden import association */}
            <FormField
              control={form.control}
              name="externalSource"
              render={() => <div className="hidden" />}
            />
            <FormField
              control={form.control}
              name="externalId"
              render={() => <div className="hidden" />}
            />

            <Button type="submit" className="w-full" disabled={isSaving}>
              {isSaving
                ? "Saving…"
                : isEdit
                  ? "Save changes"
                  : future
                    ? "Save gig"
                    : "Log gig"}
            </Button>

            {createGigMutation.isError || updateGigMutation.isError ? (
              <Alert variant="destructive" className="mt-4">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>Couldn’t save</AlertTitle>
                <AlertDescription>
                  {(createGigMutation.error as any)?.message ??
                    (updateGigMutation.error as any)?.message ??
                    "Failed to save gig."}
                </AlertDescription>
              </Alert>
            ) : null}
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
