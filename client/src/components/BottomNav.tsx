import { Link, useLocation } from "wouter";
import { Music, Sparkles, Plus, BarChart3, User } from "lucide-react";

type Tab = {
  path: string;
  label: string;
  icon: React.ElementType;
  primary?: boolean;
};

const tabs: Tab[] = [
  { path: "/gigs", label: "Gigs", icon: Music },
  { path: "/discover", label: "Discover", icon: Sparkles },
  { path: "/add", label: "Add", icon: Plus, primary: true },
  { path: "/stats", label: "Stats", icon: BarChart3 },
  { path: "/profile", label: "Profile", icon: User },
];

export default function BottomNav() {
  const [location] = useLocation();

  return (
    <nav
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        height: 64,
        display: "flex",
        backgroundColor: "#000",
        borderTop: "1px solid #262626",
        zIndex: 50,
      }}
    >
      {tabs.map((tab) => {
        const isActive = location === tab.path;
        const Icon = tab.icon;

        return (
          <Link
            key={tab.path}
            href={tab.path}
            style={{
              flex: 1,
              textDecoration: "none",
              color: isActive ? "#ffffff" : "#9ca3af",
            }}
          >
            <div
              style={{
                height: "100%",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 4,
                fontSize: 12,
                fontWeight: tab.primary ? 600 : 400,
              }}
            >
              <Icon size={tab.primary ? 26 : 20} />
              <span>{tab.label}</span>
            </div>
          </Link>
        );
      })}
    </nav>
  );
}
