import { Link } from "@tanstack/react-router";
import {
  Activity,
  BarChart3,
  Bell,
  Cctv,
  ChevronLeft,
  Clapperboard,
  CarFront,
  LayoutDashboard,
  Radar,
  Settings as SettingsIcon,
  ShieldAlert,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandLogo } from "@/components/BrandLogo";

const NAV_GROUPS = [
  {
    label: "Operations",
    items: [
      { to: "/", label: "Dashboard", icon: LayoutDashboard },
      { to: "/detected-vehicles", label: "Detected Vehicles", icon: CarFront },
      { to: "/live-tracking", label: "Recorded CCTV Analysis", icon: Activity },
      { to: "/blacklisted-vehicles", label: "Blacklisted Vehicles", icon: ShieldAlert },
      { to: "/recorded-video-processing", label: "Recorded Video Processing", icon: Clapperboard },
      { to: "/alerts", label: "Alerts", icon: Bell },
    ],
  },
  {
    label: "Insights",
    items: [
      { to: "/analytics", label: "Analytics", icon: BarChart3 },
      { to: "/cameras", label: "Cameras", icon: Cctv },
    ],
  },
  {
    label: "System",
    items: [{ to: "/settings", label: "Settings", icon: SettingsIcon }],
  },
];

/** Collapsible primary navigation. */
export function Sidebar({ collapsed, onToggle, mobileOpen = false, onNavigate }) {
  return (
    <aside
      aria-label="Main navigation"
      className={cn(
        "fixed inset-y-0 left-0 z-40 flex flex-col border-r border-sidebar-border bg-sidebar shadow-lg transition-[width,transform] duration-300 lg:translate-x-0",
        collapsed ? "w-17" : "w-[min(78vw,18rem)]",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
        collapsed ? "lg:w-17" : "lg:w-60",
      )}
    >
      <div className="flex h-14 items-center gap-3 border-b border-sidebar-border px-4">
        <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md bg-primary/12 p-0.5 ring-1 ring-primary/25">
          <BrandLogo className="brand-logo-sidebar" />
        </span>
        {!collapsed && (
          <div className="min-w-0">
            <p className="truncate font-mono text-[13px] font-semibold tracking-tight">
              CITY TRACK
            </p>
            <p className="truncate text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
              Urban traffic intelligence
            </p>
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-2 py-3">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            {!collapsed && <p className="data-label px-3 pb-1">{group.label}</p>}
            {group.items.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                onClick={onNavigate}
                title={collapsed ? label : undefined}
                activeOptions={{ exact: to === "/" }}
                activeProps={{
                  className:
                    "bg-primary/12 text-primary before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-[2px] before:rounded-full before:bg-primary",
                  "aria-current": "page",
                }}
                inactiveProps={{
                  className:
                    "text-muted-foreground hover:bg-sidebar-accent hover:text-foreground",
                }}
                className={cn(
                  "relative flex items-center gap-3 rounded-md px-3 py-2 text-[13px] font-medium transition-colors",
                  collapsed && "justify-center px-0",
                )}
              >
                <Icon className="size-4.25 shrink-0" aria-hidden="true" />
                {!collapsed && <span className="truncate">{label}</span>}
              </Link>
            ))}
          </div>
        ))}
      </nav>

      <button
        type="button"
        onClick={onToggle}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className="hidden items-center gap-3 border-t border-sidebar-border px-4 py-3 text-[11px] uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:text-foreground lg:flex"
      >
        <ChevronLeft
          className={cn("size-4 transition-transform", collapsed && "rotate-180")}
          aria-hidden="true"
        />
        {!collapsed && <span>Collapse</span>}
      </button>
    </aside>
  );
}

export default Sidebar;
