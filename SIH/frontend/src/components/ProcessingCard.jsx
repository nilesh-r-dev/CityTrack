import { Clock3, Cpu, MapPinned, ScanText } from "lucide-react";

export function ProcessingCard({ video, index }) {
  const progress = Math.max(0, Math.min(100, video.progress || 0));

  return (
    <div className="glass-panel overflow-hidden">
      <div className="panel-head">
        <h3 className="data-label">{video.camera || `Camera ${index + 1}`}</h3>
        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
          {video.status || "Waiting"}
        </span>
      </div>

      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Video</p>
            <p className="mt-1 truncate font-medium text-foreground">{video.name}</p>
          </div>
          <div className="h-12 w-12 overflow-hidden rounded-md border border-border bg-secondary/40">
            <div className="flex h-full items-center justify-center bg-gradient-to-br from-primary/20 to-secondary text-primary">
              <ScanText className="size-5" aria-hidden="true" />
            </div>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            <span>Processing progress</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-secondary">
            <div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <Metric label="Current Frame" value={`${video.currentFrame || 0} / ${video.totalFrames || 10000}`} icon={Cpu} />
          <Metric label="Vehicles Detected" value={`${video.vehiclesDetected || 0}`} icon={MapPinned} />
          <Metric label="Number Plates Found" value={`${video.platesFound || 0}`} icon={ScanText} />
          <Metric label="OCR Success Rate" value={`${video.ocrRate || 0}%`} icon={Clock3} />
        </div>

        {Array.isArray(video.detectedPlates) && video.detectedPlates.length > 0 ? (
          <div className="rounded-lg border border-border bg-secondary/40 p-3">
            <p className="mb-2 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">Detected plates</p>
            <div className="flex flex-wrap gap-2">
              {video.detectedPlates.map((plate, idx) => (
                <span key={`${plate}-${idx}`} className="rounded-md border border-primary/30 bg-primary/10 px-2 py-1 font-mono text-xs text-primary">
                  {plate}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        <div className="rounded-lg border border-border bg-secondary/40 px-3 py-2 text-xs text-muted-foreground">
          Estimated remaining time: <span className="font-mono text-foreground">{video.eta || "02:40"}</span>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value, icon: Icon }) {
  return (
    <div className="rounded-lg border border-border bg-secondary/40 p-2.5">
      <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
        <Icon className="size-3" aria-hidden="true" />
        {label}
      </div>
      <p className="mt-2 font-mono text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

export default ProcessingCard;
