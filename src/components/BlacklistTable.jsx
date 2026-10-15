import { Eye, PencilLine, Trash2 } from "lucide-react";

import { EmptyState } from "./EmptyState";

const statusStyles = {
  Active: "border-success/30 bg-success/10 text-success",
  Detected: "border-primary/30 bg-primary/10 text-primary",
  Archived: "border-muted-foreground/30 bg-secondary text-muted-foreground",
};

const severityStyles = {
  critical: "border-destructive/30 bg-destructive/10 text-destructive",
  warning: "border-warning/40 bg-warning/10 text-warning",
  normal: "border-success/30 bg-success/10 text-success",
};

export function BlacklistTable({
  entries = [],
  emptyTitle = "No blacklisted vehicles.",
  emptyDescription = "Add a vehicle to begin tracking flare events and repeat offenders.",
  onDelete,
}) {
  if (!entries.length) {
    return (
      <div className="p-4">
        <EmptyState title={emptyTitle} description={emptyDescription} />
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] border-collapse text-[13px]">
        <thead>
          <tr className="bg-secondary/40 text-left">
            <th className="data-label px-3 py-2">Vehicle Number</th>
            <th className="data-label px-3 py-2">Vehicle Type</th>
            <th className="data-label px-3 py-2">Reason</th>
            <th className="data-label px-3 py-2">Severity</th>
            <th className="data-label px-3 py-2">Status</th>
            <th className="data-label px-3 py-2">Last Seen</th>
            <th className="data-label px-3 py-2">Actions</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry) => (
            <tr key={entry.id} className="border-t border-border transition-colors hover:bg-secondary/40">
              <td className="px-3 py-2 font-mono font-semibold tracking-tight">{entry.vehicleNumber}</td>
              <td className="px-3 py-2 text-muted-foreground">{entry.vehicleType}</td>
              <td className="px-3 py-2 text-muted-foreground">{entry.reason}</td>
              <td className="px-3 py-2">
                <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${severityStyles[entry.severity || entry.priority || "normal"] || "border-border bg-secondary text-muted-foreground"}`}>
                  {entry.severity || entry.priority || "normal"}
                </span>
              </td>
              <td className="px-3 py-2">
                <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] ${statusStyles[entry.status] || "border-border bg-secondary text-muted-foreground"}`}>
                  {entry.status}
                </span>
              </td>
              <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground">
                {entry.lastSeen ? new Date(entry.lastSeen).toLocaleString() : "—"}
              </td>
              <td className="px-3 py-2">
                <div className="flex items-center gap-2">
                  <button type="button" className="rounded border border-border bg-secondary/60 p-1.5 text-muted-foreground hover:text-foreground" aria-label={`View ${entry.vehicleNumber}`}>
                    <Eye className="size-3.5" aria-hidden="true" />
                  </button>
                  <button type="button" className="rounded border border-border bg-secondary/60 p-1.5 text-muted-foreground hover:text-foreground" aria-label={`Edit ${entry.vehicleNumber}`}>
                    <PencilLine className="size-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete?.(entry.id)}
                    className="rounded border border-border bg-secondary/60 p-1.5 text-destructive hover:bg-destructive/10"
                    aria-label={`Delete ${entry.vehicleNumber}`}
                  >
                    <Trash2 className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default BlacklistTable;
