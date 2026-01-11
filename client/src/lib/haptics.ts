const HAPTICS_KEY = "wegig:hapticsEnabled";

export function getHapticsEnabled(): boolean {
  const raw = localStorage.getItem(HAPTICS_KEY);
  if (raw === null) return true; // default ON
  return raw === "true";
}

export function setHapticsEnabled(enabled: boolean) {
  localStorage.setItem(HAPTICS_KEY, enabled ? "true" : "false");
}

export function vibrate(pattern: number | number[]) {
  if (!getHapticsEnabled()) return;

  // Web vibration works mainly on Android; iOS Safari often ignores it.
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    (navigator as any).vibrate(pattern);
  }
}

export const HAPTIC = {
  light: () => vibrate(20),
  success: () => vibrate([25, 40, 25]),
  milestone: () => vibrate([40, 60, 40]),
};
