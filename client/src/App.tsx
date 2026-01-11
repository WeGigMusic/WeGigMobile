import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Gigs from "@/pages/Gigs";
import Discover from "@/pages/Discover";
import AddGig from "@/pages/AddGig";
import Stats from "@/pages/Stats";
import Profile from "@/pages/Profile";
import Artist from "@/pages/Artist";
import NotFound from "@/pages/not-found";
import BottomNav from "@/components/BottomNav";
import { useOfflineSync } from "@/offline/useOfflineSync";
import { countPendingOfflineDrafts } from "@/offline/offlineDrafts";
import { useEffect, useState } from "react";

function Router() {
  return (
    <Switch>
      <Route
        path="/"
        component={() => {
          window.location.replace("/gigs");
          return null;
        }}
      />

      <Route path="/gigs" component={Gigs} />
      <Route path="/discover" component={Discover} />
      <Route path="/add" component={AddGig} />
      <Route path="/stats" component={Stats} />
      <Route path="/profile" component={Profile} />
      <Route path="/artist/:name" component={Artist} />
      <Route component={NotFound} />
    </Switch>
  );
}

function OfflineBanner({
  isOnline,
  pending,
  justUploaded,
}: {
  isOnline: boolean;
  pending: number;
  justUploaded: number | null;
}) {
  const [dismissed, setDismissed] = useState(false);

  // Show when offline OR when there are pending drafts OR briefly after upload success
  const show = !dismissed && (!isOnline || pending > 0 || justUploaded != null);
  if (!show) return null;

  let tone = "bg-amber-500 text-black";
  let title = "Offline mode";
  let message =
    "No signal — any gigs you save will upload automatically later.";

  if (isOnline && pending > 0) {
    tone = "bg-emerald-600 text-white";
    title = "Syncing";
    message = `Uploading ${pending} saved gig${pending === 1 ? "" : "s"} in the background…`;
  }

  if (justUploaded != null) {
    tone = "bg-emerald-700 text-white";
    title = "Uploaded";
    message = `${justUploaded} gig${justUploaded === 1 ? "" : "s"} uploaded successfully.`;
  }

  return (
    <div className={`sticky top-0 z-50 w-full ${tone}`}>
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-3 py-2">
        <div className="min-w-0">
          <div className="text-sm font-semibold">{title}</div>
          <div className="text-xs opacity-90">{message}</div>
        </div>

        <button
          type="button"
          className="shrink-0 rounded-md bg-black/10 px-2 py-1 text-xs font-medium hover:bg-black/15"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}

function App() {
  const { isOnline } = useOfflineSync();

  const [pending, setPending] = useState<number>(() => {
    if (typeof window === "undefined") return 0;
    return countPendingOfflineDrafts();
  });

  const [justUploaded, setJustUploaded] = useState<number | null>(null);

  // Keep pending count fresh (cheap polling + online/offline events)
  useEffect(() => {
    if (typeof window === "undefined") return;

    const update = () => {
      const next = countPendingOfflineDrafts();

      setPending((prev) => {
        // had drafts -> now zero while online = upload success moment
        if (prev > 0 && next === 0 && isOnline) {
          setJustUploaded(prev);
          window.setTimeout(() => setJustUploaded(null), 3000);
        }
        return next;
      });
    };

    const onOnline = () => update();
    const onOffline = () => update();
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    // Also update if localStorage changes (other tabs)
    const onStorage = (e: StorageEvent) => {
      if ((e.key ?? "").startsWith("wegig:offlineGigDrafts")) update();
    };
    window.addEventListener("storage", onStorage);

    // Poll lightly so UI reflects sync results
    const t = window.setInterval(update, 1500);

    update();

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("storage", onStorage);
      window.clearInterval(t);
    };
  }, [isOnline]);

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />

        <OfflineBanner
          isOnline={isOnline}
          pending={pending}
          justUploaded={justUploaded}
        />

        <div style={{ paddingBottom: 56 }}>
          <Router />
        </div>

        <BottomNav />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
