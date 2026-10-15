function _nullishCoalesce(lhs, rhsFn) { if (lhs != null) { return lhs; } else { return rhsFn(); } }
import { Cctv, MapPin, Pencil, Trash2 } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

/** Single camera tile used on the Cameras grid. */
export function CameraCard({ camera, onEdit, onRemove }) {
  const online = camera.status !== "offline";
  return (
    <article className="rounded-md border border-border bg-panel-raised/60 p-3 transition-colors hover:border-primary/40">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/12 text-primary ring-1 ring-primary/20">
            <Cctv className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="truncate font-mono text-[13px] font-semibold">{camera.name}</h3>
            <p className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
              <MapPin className="size-3 shrink-0" aria-hidden="true" />
              {_nullishCoalesce(camera.location, () => ( "Location not provided"))}
            </p>
          </div>
        </div>
        <span
          className={cn(
            "inline-flex shrink-0 items-center gap-1.5 rounded border border-border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest",
            online ? "text-success" : "text-muted-foreground",
          )}
        >
          <span
            className={cn("size-1.5 rounded-full", online ? "bg-success" : "bg-muted-foreground")}
            aria-hidden="true"
          />
          {online ? "Online" : "Offline"}
        </span>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-border pt-2">
        <span className="data-label">Last detection</span>
        <span className="font-mono text-[11px] text-muted-foreground">
          {camera.last_detection_at ? new Date(camera.last_detection_at).toLocaleString() : "—"}
        </span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="font-mono text-[10px] text-muted-foreground">
          {Number(camera.lat).toFixed(5)}, {Number(camera.lng).toFixed(5)}
        </span>
        {onEdit ? (
          <div className="flex items-center">
            <Button type="button" variant="ghost" size="sm" onClick={onEdit} aria-label={`Edit ${camera.name}`}>
              <Pencil aria-hidden="true" />
              Edit
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive"
              onClick={onRemove}
              aria-label={`Remove ${camera.name}`}
            >
              <Trash2 aria-hidden="true" />
              Remove
            </Button>
          </div>
        ) : null}
      </div>
    </article>
  );
}

export default CameraCard;
