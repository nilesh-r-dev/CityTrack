import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Bell, Menu, Search, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppSettings } from "@/hooks/useAppSettings";

/** Top command bar: plate search, live status, alerts, operator, clock. */
export function Navbar({ onMenuClick, connection = "connecting", alertCount = 0 }) {
  const navigate = useNavigate();
  const settings = useAppSettings();
  const [plate, setPlate] = useState("");
  const [now, setNow] = useState(null);

  // Clock is client-only to avoid a server/client render mismatch.
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const submit = (e) => {
    e.preventDefault();
    const q = plate.trim().toUpperCase();
    if (!q) return;
    navigate({ to: "/live-tracking", search: { plate: q } });
  };

  const online = connection === "open";

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/85 px-3 backdrop-blur-md sm:gap-3 sm:px-4">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Open navigation"
        className="grid size-9 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground lg:hidden"
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>

      <form onSubmit={submit} role="search" className="min-w-0 flex-1 max-w-sm">
        <label htmlFor="plate-search" className="sr-only">
          Search vehicle number
        </label>
        <div className="flex items-center gap-2 rounded-md border border-input bg-secondary/50 px-2.5 transition-colors focus-within:border-ring focus-within:bg-secondary">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            id="plate-search"
            value={plate}
            onChange={(e) => setPlate(e.target.value)}
            placeholder="Search plate — MH12AB1234"
            className="h-9 w-full bg-transparent font-mono text-[13px] uppercase outline-none placeholder:font-sans placeholder:normal-case placeholder:text-muted-foreground"
          />
        </div>
      </form>

      <div className="ml-auto flex items-center gap-2">
        <span
          className={cn(
            "hidden items-center gap-2 rounded-md border border-border bg-secondary/40 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] sm:flex",
            online ? "text-success" : "text-muted-foreground",
          )}
          title={`Live feed ${connection}`}
        >
          <span className="relative flex size-1.5">
            {online && (
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-success/70" />
            )}
            <span
              className={cn(
                "relative inline-flex size-1.5 rounded-full",
                online ? "bg-success" : "bg-muted-foreground",
              )}
            />
          </span>
          {online ? "Live" : "Offline"}
        </span>

        <button
          type="button"
          onClick={() => navigate({ to: "/alerts" })}
          aria-label={`Alerts${alertCount ? `, ${alertCount} active` : ""}`}
          className="relative grid size-9 place-items-center rounded-md border border-border text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <Bell className="size-4.5" aria-hidden="true" />
          {alertCount > 0 && (
            <span className="absolute -right-1 -top-1 min-w-4 rounded-full bg-destructive px-1 text-[10px] font-semibold leading-4 text-destructive-foreground">
              {alertCount}
            </span>
          )}
        </button>

        <div className="flex items-center gap-2 rounded-md border border-border bg-secondary/40 px-2 py-1.5">
          <span className="grid size-6 place-items-center rounded-full bg-primary/15 text-primary">
            <UserRound className="size-3.5" aria-hidden="true" />
          </span>
          <div className="hidden leading-tight sm:block">
            <p className="text-[11px] font-medium">Control Room Operator</p>
            <p className="font-mono text-[10px] text-muted-foreground" suppressHydrationWarning>
              {now ? now.toLocaleTimeString(undefined, { hour12: settings.timeFormat === "12h" }) : "--:--:--"}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}

export default Navbar;
