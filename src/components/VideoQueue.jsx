import { ChevronDown } from "lucide-react";

const CAMERA_OPTIONS = [
  "Camera 1",
  "Camera 2",
  "Camera 3",
  "Camera 4",
];

export function VideoQueue({ videos = [], onCameraChange }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-[13px]">
        <thead>
          <tr className="bg-secondary/40 text-left">
            <th className="data-label px-3 py-2">Video</th>
            <th className="data-label px-3 py-2">Camera</th>
            <th className="data-label px-3 py-2">Status</th>
          </tr>
        </thead>
        <tbody>
          {videos.map((video) => (
            <tr key={video.id} className="border-t border-border">
              <td className="px-3 py-2 font-medium text-foreground">{video.name}</td>
              <td className="px-3 py-2">
                <div className="relative">
                  <select
                    value={video.camera}
                    onChange={(event) => onCameraChange?.(video.id, event.target.value)}
                    className="h-9 w-full appearance-none rounded-md border border-input bg-secondary/60 px-3 pr-8 text-sm outline-none focus:border-ring"
                  >
                    {CAMERA_OPTIONS.map((camera) => (
                      <option key={camera} value={camera}>{camera}</option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                </div>
              </td>
              <td className="px-3 py-2">
                <span className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-primary">
                  {video.status}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default VideoQueue;
