import React from "react";
import { Link } from "wouter";
import logo from "@/assets/wegig-main.png";

type Props = {
  href?: string; // default /gigs
  right?: React.ReactNode;

  // ✅ additive
  title?: string;
  showBack?: boolean;
  backLabel?: string; // default "Back"
  compact?: boolean;
};

export default function AppHeader({
  href = "/gigs",
  right,
  title,
  showBack = false,
  backLabel = "Back",
  compact = false,
}: Props) {
  const h = compact ? "h-14" : "h-16";

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div
        className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 ${h} flex items-center justify-between gap-3`}
      >
        <div className="flex items-center gap-3 min-w-0">
          {showBack ? (
            <Link
              href={href}
              className="text-sm text-muted-foreground hover:text-foreground transition"
              aria-label={backLabel}
            >
              ← {backLabel}
            </Link>
          ) : (
            <Link href={href} aria-label="Go to gigs">
              <img
                src={logo}
                alt="WeGig"
                className="h-12 w-auto cursor-pointer transition-opacity hover:opacity-90 active:opacity-80"
                data-testid="img-logo"
              />
            </Link>
          )}

          {title ? (
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">{title}</div>
            </div>
          ) : null}
        </div>

        <div className="flex items-center gap-3 shrink-0">{right}</div>
      </div>
    </header>
  );
}
