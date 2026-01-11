import { useEffect, useRef, useState } from "react";
import {
  loadOfflineDrafts,
  saveOfflineDrafts,
  updateOfflineGigDraft,
  type OfflineGigDraft,
} from "./offlineDrafts";

async function postGig(payload: any) {
  const r = await fetch("/api/gigs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const text = await r.text().catch(() => "");
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  return { ok: r.ok, status: r.status, data };
}

export function useOfflineSync() {
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const syncingRef = useRef(false);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    if (!isOnline) return;
    if (syncingRef.current) return;

    const run = async () => {
      syncingRef.current = true;
      try {
        const drafts = loadOfflineDrafts();
        if (!drafts.length) return;

        for (const d of drafts) {
          if (d.status === "synced" || d.status === "syncing") continue;

          updateOfflineGigDraft(d.id, {
            status: "syncing",
            lastError: undefined,
          });

          const res = await postGig(d.payload);

          if (res.ok) {
            updateOfflineGigDraft(d.id, {
              status: "synced",
              lastError: undefined,
            });
            continue;
          }

          if (res.status >= 400 && res.status < 500) {
            updateOfflineGigDraft(d.id, {
              status: "needs_review",
              lastError:
                typeof res.data === "string"
                  ? res.data
                  : (res.data?.message ?? "Needs review"),
            });
            continue;
          }

          updateOfflineGigDraft(d.id, {
            status: "failed",
            lastError:
              typeof res.data === "string"
                ? res.data
                : (res.data?.message ?? "Upload failed"),
          });
        }

        // write back any in-memory changes (we mainly use updateOfflineGigDraft)
        saveOfflineDrafts(loadOfflineDrafts());
      } finally {
        syncingRef.current = false;
      }
    };

    run();
  }, [isOnline]);

  return { isOnline };
}
