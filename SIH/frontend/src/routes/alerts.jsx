 function _nullishCoalesce(lhs, rhsFn) { if (lhs != null) { return lhs; } else { return rhsFn(); } }import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";
import { api } from "@/services/api";
import { useApiQuery } from "@/hooks/useApiQuery";
import { useLiveSocket } from "@/hooks/useLiveSocket";
import { AlertPanel } from "@/components/AlertPanel";
import { PageHeader } from "@/components/PageHeader";
import { cn } from "@/lib/utils";


const FILTERS = ["all", "critical", "warning", "normal"] ;

export const Route = createFileRoute("/alerts")({
  head: () => ({
    meta: [
      { title: "Alerts — ANPR Traffic Command Center" },
      {
        name: "description",
        content: "Real-time ANPR alerts by severity with camera location and timestamp.",
      },
      { property: "og:title", content: "Alerts — ANPR Traffic Command Center" },
      {
        property: "og:description",
        content: "Real-time ANPR alerts by severity, camera and time.",
      },
    ],
  }),
  component: AlertsPage,
});

function AlertsPage() {
  const alertsQuery = useApiQuery(["alerts"], api.getAlerts);
  const [live, setLive] = useState([]);
  const [filter, setFilter] = useState("all");

  useLiveSocket(
    useCallback((event) => {
      if (event.type === "alert") setLive((prev) => [event.payload , ...prev].slice(0, 100));
    }, []),
  );

  const alerts = useMemo(() => {
    const all = [...live, ...(_nullishCoalesce(alertsQuery.data, () => ( [])))];
    const unique = new Map();
    for (const alert of all) {
      const key = alert.id ?? `${alert.plate}:${alert.timestamp}:${alert.type}`;
      unique.set(key, alert);
    }
    const deduplicated = [...unique.values()];
    return filter === "all" ? deduplicated : deduplicated.filter((a) => (_nullishCoalesce(a.severity, () => ( "normal"))) === filter);
  }, [live, alertsQuery.data, filter]);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Operations / Alerts"
        title="Alerts"
        subtitle="Streamed directly from the detection engine"
      />

      <div role="group" aria-label="Filter alerts by severity" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={cn(
              "rounded-md border border-border px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-widest transition-colors",
              filter === f
                ? "border-primary/40 bg-primary/12 text-primary"
                : "text-muted-foreground hover:bg-secondary hover:text-foreground",
            )}
          >
            {f}
          </button>
        ))}
      </div>

      <section className="glass-panel overflow-hidden">
        <div className="panel-head">
          <h2 className="data-label">Alert stream</h2>
          <span className="font-mono text-[10px] text-muted-foreground/70">{alerts.length}</span>
        </div>
        <AlertPanel
          alerts={alerts}
          loading={alertsQuery.isLoading}
          minimumSeverity="normal"
          emptyMessage="No alerts available."
          detail={alertsQuery.errorMessage}
        />
      </section>
    </div>
  );
}
