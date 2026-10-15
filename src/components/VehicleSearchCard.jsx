import { Clock3, MapPinned, ShieldAlert, TrendingUp } from "lucide-react";

import { EmptyState } from "./EmptyState";

export function VehicleSearchCard({ result, notFound = false, emptyState }) {
  if (!result && !notFound) {
    return emptyState || (
      <EmptyState
        icon={ShieldAlert}
        title="No detection found."
        description="Search a plate to find its camera, timestamp, and route summary."
      />
    );
  }

  if (notFound || !result) {
    return emptyState || (
      <EmptyState
        icon={ShieldAlert}
        title="No detection found."
        description="The matched plate does not currently exist in the recorded detection feed."
      />
    );
  }

  return (
    <div className="glass-panel overflow-hidden">
      <div className="panel-head">
        <h2 className="data-label">Detection result</h2>
        <span className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-primary">
          Detected
        </span>
      </div>
      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-[0.12em] text-muted-foreground">Vehicle Number</p>
            <p className="mt-1 font-mono text-lg font-semibold text-foreground">{result.plate}</p>
          </div>
          <span className="rounded border border-danger/30 bg-destructive/10 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-destructive">
            {result.status || "Detected"}
          </span>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <Info label="Area" value={result.area || result.camera_name || "—"} icon={MapPinned} />
          <Info label="Camera Name" value={result.camera_name || "—"} icon={MapPinned} />
          <Info label="Last Seen" value={result.timestamp ? new Date(result.timestamp).toLocaleString() : "—"} icon={Clock3} />
          <Info label="Source Video" value={result.video_name || "—"} icon={Clock3} />
          <Info label="Confidence Score" value={`${result.confidence || 0}%`} icon={TrendingUp} />
          <Info label="Route Summary" value={result.route_summary || "Route generated"} icon={MapPinned} />
        </div>
      </div>
    </div>
  );
}

function Info({ label, value, icon: Icon }) {
  return (
    <div className="rounded-lg border border-border bg-secondary/40 p-3">
      <div className="flex items-center gap-2 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
        <Icon className="size-3.5" aria-hidden="true" />
        {label}
      </div>
      <p className="mt-2 text-sm font-medium text-foreground">{value}</p>
    </div>
  );
}

export default VehicleSearchCard;
