import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { User, Music, MapPin, Ticket, Heart } from "lucide-react";
import { useLocation } from "wouter";

import AppHeader from "@/components/AppHeader";
import BadgeStrip from "@/components/BadgeStrip";
import { getHapticsEnabled, setHapticsEnabled } from "@/lib/haptics";

type Gig = {
  id: string;
  artist: string;
  venue: string;
  date: string;
  city?: string | null;
  notes?: string | null;
};

const AVATAR_KEY = "wegig_avatar_dataurl";
const FIRST_GIG_ID_KEY = "wegig_first_gig_id";
const FAV_EVER_GIG_ID_KEY = "wegig_favourite_ever_gig_id";

function fileToResizedDataUrl(
  file: File,
  maxW: number,
  maxH: number,
  quality: number,
) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Failed to load image"));
      img.onload = () => {
        const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
        const w = Math.round(img.width * ratio);
        const h = Math.round(img.height * ratio);

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;

        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("No canvas context"));

        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function formatGigTitle(g: Gig) {
  const a = String(g.artist ?? "").trim();
  const v = String(g.venue ?? "").trim();
  return [a, v].filter(Boolean).join(" — ");
}

function normalizeArtistName(v: unknown) {
  return String(v ?? "").trim();
}

export default function Profile() {
  const [, setLocation] = useLocation();

  const [displayName, setDisplayName] = useState("Gig Lover");
  const [city, setCity] = useState("");
  const [hapticsEnabled, setHapticsEnabledState] = useState(true);
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);

  // trigger re-read of localStorage when user returns to Profile
  const [lsTick, setLsTick] = useState(0);

  // animated badge pop for the identity badges
  const [pulseOriginStory, setPulseOriginStory] = useState(false);
  const [pulseThatOneNight, setPulseThatOneNight] = useState(false);

  useEffect(() => {
    const savedName = localStorage.getItem("wegig_display_name");
    if (savedName) setDisplayName(savedName);

    const savedCity = localStorage.getItem("wegig_city");
    if (savedCity) setCity(savedCity);

    setHapticsEnabledState(getHapticsEnabled());

    const savedAvatar = localStorage.getItem(AVATAR_KEY);
    if (savedAvatar) setAvatarDataUrl(savedAvatar);

    // bump tick on focus so Profile reflects pins set in Gigs
    const onFocus = () => setLsTick((t) => t + 1);
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  function saveDisplayName(value: string) {
    setDisplayName(value);
    localStorage.setItem("wegig_display_name", value);
  }

  function saveCity(value: string) {
    // ✅ additive refinement: trim (but keep user’s casing)
    const v = value.replace(/\s+/g, " ").trimStart(); // don’t destroy mid-typing
    setCity(v);
    localStorage.setItem("wegig_city", v.trim());
  }

  async function handleAvatarFile(file: File) {
    if (!file.type.startsWith("image/")) return;
    try {
      const dataUrl = await fileToResizedDataUrl(file, 256, 256, 0.85);
      localStorage.setItem(AVATAR_KEY, dataUrl);
      setAvatarDataUrl(dataUrl);
    } catch (e) {
      console.error(e);
      // non-fatal; keep existing behavior (just don’t crash)
    }
  }

  function removeAvatar() {
    localStorage.removeItem(AVATAR_KEY);
    setAvatarDataUrl(null);
  }

  const { data } = useQuery({
    queryKey: ["gigs"],
    queryFn: async () => {
      const res = await fetch("/api/gigs");
      if (!res.ok) throw new Error("Failed to fetch gigs");
      return res.json();
    },
  });

  const gigs: Gig[] = data?.gigs ?? [];

  const pinnedIds = useMemo(() => {
    // eslint-disable-next-line @typescript-eslint/no-unused-expressions
    lsTick;
    return {
      firstId: localStorage.getItem(FIRST_GIG_ID_KEY) ?? "",
      favId: localStorage.getItem(FAV_EVER_GIG_ID_KEY) ?? "",
    };
  }, [lsTick]);

  const firstGig = useMemo(
    () =>
      pinnedIds.firstId
        ? gigs.find((g) => g.id === pinnedIds.firstId)
        : undefined,
    [gigs, pinnedIds.firstId],
  );

  const favGig = useMemo(
    () =>
      pinnedIds.favId ? gigs.find((g) => g.id === pinnedIds.favId) : undefined,
    [gigs, pinnedIds.favId],
  );

  const hasFirst = Boolean(pinnedIds.firstId && firstGig);
  const hasFav = Boolean(pinnedIds.favId && favGig);

  // animate pop when pins appear/refresh
  useEffect(() => {
    if (!hasFirst) return;
    setPulseOriginStory(true);
    window.setTimeout(() => setPulseOriginStory(false), 650);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinnedIds.firstId, !!firstGig]);

  useEffect(() => {
    if (!hasFav) return;
    setPulseThatOneNight(true);
    window.setTimeout(() => setPulseThatOneNight(false), 650);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinnedIds.favId, !!favGig]);

  const totalGigs = gigs.length;

  const artistCount: Record<string, number> = {};
  gigs.forEach((gig) => {
    artistCount[gig.artist] = (artistCount[gig.artist] || 0) + 1;
  });
  const topArtist = Object.entries(artistCount).sort((a, b) => b[1] - a[1])[0];

  const venueCount: Record<string, number> = {};
  gigs.forEach((gig) => {
    venueCount[gig.venue] = (venueCount[gig.venue] || 0) + 1;
  });
  const topVenue = Object.entries(venueCount).sort((a, b) => b[1] - a[1])[0];

  function goToArtist(name: string) {
    const a = normalizeArtistName(name);
    if (!a) return;
    setLocation(`/artist/${encodeURIComponent(a)}`);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ✅ Additive: consistent top header */}
      <AppHeader />

      <div style={{ padding: 16, color: "white" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 16,
            marginBottom: 12,
          }}
        >
          <div
            style={{
              width: 56,
              height: 56,
              borderRadius: "50%",
              backgroundColor: "#1f2937",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              overflow: "hidden",
            }}
          >
            {avatarDataUrl ? (
              <img
                src={avatarDataUrl}
                alt="Profile"
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            ) : (
              <User size={28} />
            )}
          </div>

          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 20, fontWeight: 600 }}>{displayName}</div>
            <div style={{ fontSize: 13, color: "#9ca3af" }}>
              {city ? city : "Your gig history"}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 8, marginBottom: 18 }}>
          <input
            type="file"
            accept="image/*"
            id="avatar-upload"
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleAvatarFile(f);
              e.currentTarget.value = "";
            }}
          />

          <button
            onClick={() => document.getElementById("avatar-upload")?.click()}
            style={{
              padding: "8px 12px",
              borderRadius: 8,
              backgroundColor: "#111",
              border: "1px solid #262626",
              color: "white",
              cursor: "pointer",
            }}
          >
            Change photo
          </button>

          <button
            onClick={removeAvatar}
            disabled={!avatarDataUrl}
            style={{
              padding: "8px 12px",
              borderRadius: 8,
              backgroundColor: "#111",
              border: "1px solid #262626",
              color: avatarDataUrl ? "#9ca3af" : "#4b5563",
              cursor: avatarDataUrl ? "pointer" : "not-allowed",
              opacity: avatarDataUrl ? 1 : 0.6,
            }}
          >
            Remove
          </button>
        </div>

        <Section title="Identity badges">
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <MiniBadge
              title="Origin Story"
              subtitle="Mark a gig as your first"
              unlocked={hasFirst}
              pulse={pulseOriginStory}
            />
            <MiniBadge
              title="That One Night"
              subtitle="Mark a gig as your favourite"
              unlocked={hasFav}
              pulse={pulseThatOneNight}
            />
          </div>
        </Section>

        <Section title="Pinned gigs">
          <PinnedGigRow
            icon={<Ticket size={16} />}
            label="First gig"
            gig={firstGig}
            emptyHint="Go to Gigs and set one as your First gig."
            onArtistClick={(name) => goToArtist(name)}
          />
          <PinnedGigRow
            icon={<Heart size={16} />}
            label="Favourite ever gig"
            gig={favGig}
            emptyHint="Go to Gigs and set one as your Favourite."
            onArtistClick={(name) => goToArtist(name)}
          />
        </Section>

        <Section title="Badges">
          <BadgeStrip />
        </Section>

        <Section title="Your stats">
          <StatRow label="Total gigs" value={totalGigs} />
          {topArtist && (
            <StatRow
              icon={<Music size={16} />}
              label="Top artist"
              value={topArtist[0]}
              onClickValue={() => goToArtist(topArtist[0])}
            />
          )}
          {topVenue && (
            <StatRow
              icon={<MapPin size={16} />}
              label="Top venue"
              value={topVenue[0]}
            />
          )}
        </Section>

        <Section title="Preferences">
          <label style={labelStyle}>Display name</label>
          <input
            value={displayName}
            onChange={(e) => saveDisplayName(e.target.value)}
            placeholder="Your name"
            style={inputStyle}
          />

          <label style={{ ...labelStyle, marginTop: 16 }}>
            City (optional)
          </label>
          <input
            value={city}
            onChange={(e) => saveCity(e.target.value)}
            placeholder="e.g. London"
            style={inputStyle}
          />

          {/* ✅ Additive: subtle hint (no behavior change) */}
          <div style={{ marginTop: 8, fontSize: 12, color: "#6b7280" }}>
            Used to personalize Discover + “Next gig near you”.
          </div>

          <div
            style={{
              marginTop: 18,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div>
              <div style={{ fontSize: 12, color: "#9ca3af" }}>Haptics</div>
              <div style={{ fontSize: 13, color: "#6b7280" }}>
                Vibrate on badge unlocks
              </div>
            </div>

            <button
              onClick={() => {
                const next = !hapticsEnabled;
                setHapticsEnabledState(next);
                setHapticsEnabled(next);
              }}
              style={{
                padding: "8px 12px",
                borderRadius: 999,
                border: "1px solid #262626",
                backgroundColor: hapticsEnabled ? "#16a34a" : "#111",
                color: "white",
                cursor: "pointer",
                minWidth: 70,
                fontWeight: 600,
              }}
            >
              {hapticsEnabled ? "ON" : "OFF"}
            </button>
          </div>
        </Section>

        <Section title="Account">
          <p style={{ fontSize: 14, color: "#9ca3af", marginBottom: 12 }}>
            Sign in to sync your gigs across devices and unlock future features.
          </p>

          <DisabledAuthButton label="Continue with Apple" />
          <DisabledAuthButton label="Continue with Google" />
          <DisabledAuthButton label="Continue with Facebook" />
        </Section>
      </div>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{ marginBottom: 28 }}>
      <h3 style={{ marginBottom: 12 }}>{title}</h3>
      {children}
    </div>
  );
}

function StatRow({
  label,
  value,
  icon,
  onClickValue,
}: {
  label: string;
  value: string | number;
  icon?: React.ReactNode;
  onClickValue?: () => void;
}) {
  const clickable = typeof onClickValue === "function";
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "10px 0",
        borderBottom: "1px solid #262626",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {icon}
        <span style={{ color: "#9ca3af" }}>{label}</span>
      </div>

      <strong
        onClick={onClickValue}
        style={{
          cursor: clickable ? "pointer" : "default",
          textDecoration: clickable ? "underline" : "none",
          textUnderlineOffset: 3,
        }}
        title={clickable ? "View artist" : undefined}
      >
        {value}
      </strong>
    </div>
  );
}

function PinnedGigRow({
  label,
  gig,
  icon,
  emptyHint,
  onArtistClick,
}: {
  label: string;
  gig?: Gig;
  icon?: React.ReactNode;
  emptyHint: string;
  onArtistClick?: (artistName: string) => void;
}) {
  const artist = String(gig?.artist ?? "").trim();
  const clickable = !!artist && typeof onArtistClick === "function";

  return (
    <div style={{ borderBottom: "1px solid #262626", padding: "10px 0" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        {icon}
        <span style={{ color: "#9ca3af" }}>{label}</span>
      </div>

      {gig ? (
        <div style={{ marginTop: 6 }}>
          <div style={{ fontSize: 14, fontWeight: 700 }}>
            <span
              onClick={() => {
                if (!clickable) return;
                onArtistClick?.(artist);
              }}
              style={{
                cursor: clickable ? "pointer" : "default",
                textDecoration: clickable ? "underline" : "none",
                textUnderlineOffset: 3,
              }}
              title={clickable ? "View artist" : undefined}
            >
              {formatGigTitle(gig)}
            </span>
          </div>
          <div style={{ fontSize: 12, color: "#9ca3af" }}>
            {(gig.city ? `${gig.city} • ` : "") + (gig.date ?? "")}
          </div>
        </div>
      ) : (
        <div style={{ marginTop: 6, fontSize: 12, color: "#6b7280" }}>
          {emptyHint}
        </div>
      )}
    </div>
  );
}

function DisabledAuthButton({ label }: { label: string }) {
  return (
    <button
      disabled
      style={{
        width: "100%",
        padding: 12,
        marginBottom: 8,
        borderRadius: 6,
        backgroundColor: "#111",
        border: "1px solid #262626",
        color: "#6b7280",
        cursor: "not-allowed",
      }}
    >
      {label}
    </button>
  );
}

function MiniBadge({
  title,
  subtitle,
  unlocked,
  pulse,
}: {
  title: string;
  subtitle: string;
  unlocked: boolean;
  pulse?: boolean;
}) {
  return (
    <div
      style={{
        border: "1px solid #262626",
        backgroundColor: unlocked ? "rgba(22,163,74,0.12)" : "#111",
        borderRadius: 12,
        padding: 12,
        minWidth: 160,
        transform: pulse ? "scale(1.05)" : "scale(1)",
        boxShadow: pulse
          ? "0 0 0 2px rgba(34,197,94,0.35), 0 12px 30px rgba(34,197,94,0.18)"
          : "none",
        transition: "transform 220ms ease, box-shadow 220ms ease",
      }}
    >
      <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 2 }}>
        {title}
      </div>
      <div style={{ fontSize: 12, color: "#9ca3af", marginBottom: 10 }}>
        {subtitle}
      </div>
      <div
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          fontSize: 12,
          fontWeight: 700,
          color: unlocked ? "#16a34a" : "#6b7280",
        }}
      >
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: 999,
            backgroundColor: unlocked ? "#16a34a" : "#4b5563",
            display: "inline-block",
          }}
        />
        {unlocked ? "Unlocked" : "Locked"}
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
  padding: 12,
  borderRadius: 8,
  backgroundColor: "#111",
  border: "1px solid #262626",
  color: "white",
  outline: "none",
};
