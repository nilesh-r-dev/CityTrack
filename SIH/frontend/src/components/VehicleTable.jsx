function _nullishCoalesce(lhs, rhsFn) { if (lhs != null) { return lhs; } else { return rhsFn(); } }
import { Car } from "lucide-react";

import { EmptyState } from "./EmptyState";
import { LoadingState } from "./LoadingState";
import { useAppSettings } from "@/hooks/useAppSettings";

/** Recent detections table; horizontally scrollable on small screens. */
export function VehicleTable({
  vehicles = [],
  loading = false,
  emptyMessage = "Waiting for vehicle detections.",
  detail,
}) {
  const settings = useAppSettings();
  const cellPadding = settings.density === "comfortable" ? "px-3 py-3" : "px-3 py-2";
  if (loading) return <LoadingState label="Waiting for vehicle detections" />;
  if (vehicles.length === 0)
    return <EmptyState icon={Car} title={emptyMessage} detail={detail} />;

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse text-[13px]">
        <caption className="sr-only">Recent vehicle detections</caption>
        <thead>
          <tr className="bg-secondary/40 text-left">
            <th scope="col" className="data-label px-3 py-2">
              Number Plate
            </th>
            <th scope="col" className="data-label px-3 py-2">
              Camera
            </th>
            <th scope="col" className="data-label px-3 py-2">
              Measured Speed
            </th>
            <th scope="col" className="data-label px-3 py-2">
              Time
            </th>
            <th scope="col" className="data-label px-3 py-2">
              Status
            </th>
          </tr>
        </thead>
        <tbody>
          {vehicles.map((v, i) => (
            <tr
              key={_nullishCoalesce(v.id, () => ( `${v.plate}-${v.timestamp}-${i}`))}
              className="border-t border-border transition-colors hover:bg-secondary/40"
            >
              <td className={`${cellPadding} font-mono font-semibold tracking-tight`}>{v.plate}</td>
              <td className={`${cellPadding} text-muted-foreground`}>{_nullishCoalesce(v.camera_name, () => ( "—"))}</td>
              <td className={`${cellPadding} font-mono tabular-nums`}>{v.speed_kmh == null ? "—" : `${v.speed_kmh.toFixed(1)} km/h`}</td>
              <td className={`${cellPadding} font-mono text-[11px] text-muted-foreground`}>
                {new Date(v.timestamp).toLocaleString(undefined, { hour12: settings.timeFormat === "12h" })}
              </td>
              <td className={cellPadding}>
                <span className="rounded border border-primary/25 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-primary">
                  {_nullishCoalesce(v.status, () => ( "detected"))}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default VehicleTable;
