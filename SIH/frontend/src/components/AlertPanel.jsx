function _nullishCoalesce(lhs, rhsFn) { if (lhs != null) { return lhs; } else { return rhsFn(); } }
import { motion } from "framer-motion";
import { BellOff, MapPin, TriangleAlert } from "lucide-react";

import { cn } from "@/lib/utils";
import { EmptyState } from "./EmptyState";
import { LoadingState } from "./LoadingState";
import { useAppSettings } from "@/hooks/useAppSettings";

const SEVERITY_STYLES = {
  critical: "border-l-destructive text-destructive",
  warning: "border-l-warning text-warning",
  normal: "border-l-success text-success",
};

export function severityClass(severity) {
  return _nullishCoalesce(SEVERITY_STYLES[_nullishCoalesce(severity, () => ( "normal"))], () => ( SEVERITY_STYLES["normal"]));
}

/** Reusable live alerts list. */
export function AlertPanel({
  alerts = [],
  loading = false,
  emptyMessage = "No live alerts.",
  detail,
  className,
  minimumSeverity,
}) {
  const settings = useAppSettings();
  const severityThreshold = { normal: 0, warning: 1, critical: 2 }[
    minimumSeverity ?? settings.minSeverity
  ] ?? 1;
  const visibleAlerts = alerts.filter((alert) =>
    ({ normal: 0, warning: 1, critical: 2 }[alert.severity ?? "normal"] ?? 0) >= severityThreshold,
  );
  if (loading) return <LoadingState label="Waiting for live alerts" />;
  if (visibleAlerts.length === 0)
    return (
      <EmptyState
        icon={BellOff}
        title={alerts.length > 0 ? "No alerts meet the selected severity." : emptyMessage}
        description="Alerts appear here as soon as the engine reports a match."
        detail={detail}
      />
    );

  return (
    <ul className={cn("divide-y divide-border", className)}>
      {visibleAlerts.map((alert) => (
        <motion.li
          key={alert.id}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className={cn(
            "border-l-2 px-3 py-2.5 transition-colors hover:bg-secondary/50",
            severityClass(alert.severity),
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-mono text-[13px] font-semibold tracking-tight text-foreground">
              {alert.plate}
            </p>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em]">
              <TriangleAlert className="size-3" aria-hidden="true" />
              {_nullishCoalesce(alert.severity, () => ( "normal"))}
            </span>
          </div>
          <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
            <MapPin className="size-3" aria-hidden="true" />
            {_nullishCoalesce(_nullishCoalesce(alert.camera_name, () => ( alert.camera_location)), () => ( "Unknown camera"))}
          </p>
          <div className="mt-1 flex items-center justify-between text-[10px] text-muted-foreground/80">
            <span className="uppercase tracking-widest">{_nullishCoalesce(alert.type, () => ( "Detection alert"))}</span>
            <time className="font-mono" dateTime={alert.timestamp}>
              {new Date(alert.timestamp).toLocaleTimeString(undefined, { hour12: settings.timeFormat === "12h" })}
            </time>
          </div>
        </motion.li>
      ))}
    </ul>
  );
}

export default AlertPanel;
