 function _nullishCoalesce(lhs, rhsFn) { if (lhs != null) { return lhs; } else { return rhsFn(); } } function _optionalChain(ops) { let lastAccessLHS = undefined; let value = ops[0]; let i = 1; while (i < ops.length) { const op = ops[i]; const fn = ops[i + 1]; i += 2; if ((op === 'optionalAccess' || op === 'optionalCall') && value == null) { return undefined; } if (op === 'access' || op === 'optionalAccess') { lastAccessLHS = value; value = fn(value); } else if (op === 'call' || op === 'optionalCall') { value = fn((...args) => value.call(lastAccessLHS, ...args)); lastAccessLHS = undefined; } } return value; }import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { Search } from "lucide-react";
import { api } from "@/services/api";
import { useApiQuery } from "@/hooks/useApiQuery";
import { useLiveSocket } from "@/hooks/useLiveSocket";
import { MapPanel } from "@/components/MapPanel";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";


export const Route = createFileRoute("/live-tracking")({
  validateSearch: (search) => ({
    plate: typeof search["plate"] === "string" ? (search["plate"] ) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Live Tracking — ANPR Traffic Command Center" },
      {
        name: "description",
        content: "Track a vehicle across city cameras with its full trajectory on the live map.",
      },
      { property: "og:title", content: "Live Tracking — ANPR Traffic Command Center" },
      {
        property: "og:description",
        content: "Track a vehicle across city cameras with its full trajectory.",
      },
    ],
  }),
  component: LiveTracking,
});

function LiveTracking() {
  const { plate } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [input, setInput] = useState(_nullishCoalesce(plate, () => ( "")));

  const cameras = useApiQuery(["cameras"], api.getCameras);
  const vehicle = useApiQuery(["vehicle", plate], () => api.getVehicle(plate), Boolean(plate));
  const trajectory = useApiQuery(
    ["trajectory", plate],
    () => api.getTrajectory(plate),
    Boolean(plate),
    undefined,
    true,
  );

  const [livePosition, setLivePosition] = useState(null);
  useLiveSocket(
    useCallback(
      (event) => {
        if (!plate) return;
        if (event.type === "vehicle_position" || event.type === "vehicle_detection") {
          const payload = event.payload ;
          if (_optionalChain([payload, 'optionalAccess', _ => _.plate, 'optionalAccess', _2 => _2.toUpperCase, 'call', _3 => _3()]) === plate.toUpperCase()) setLivePosition(payload);
        }
      },
      [plate],
    ),
  );

  const current = _nullishCoalesce(_nullishCoalesce(livePosition, () => ( vehicle.data)), () => ( null));
  const points = _nullishCoalesce(_optionalChain([trajectory, 'access', _4 => _4.data, 'optionalAccess', _5 => _5.points]), () => ( []));

  return (
    <div className="grid min-h-[60vh] gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section aria-label="Tracking map" className="glass-panel min-h-[360px] overflow-hidden">
        <MapPanel
          cameras={_nullishCoalesce(cameras.data, () => ( []))}
          vehicles={current ? [current] : []}
          trajectory={_nullishCoalesce(trajectory.data, () => ( null))}
        />
      </section>

      <aside className="glass-panel flex flex-col gap-4 overflow-y-auto p-4">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            const q = input.trim().toUpperCase();
            navigate({ search: q ? { plate: q } : { plate: undefined } });
          }}
        >
          <label htmlFor="track-plate" className="text-xs font-medium text-muted-foreground">
            Vehicle number
          </label>
          <div className="mt-1 flex items-center gap-2 rounded-lg border border-input bg-secondary/60 px-3 focus-within:border-ring">
            <Search className="size-4 text-muted-foreground" aria-hidden="true" />
            <input
              id="track-plate"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="MH12AB1234"
              className="h-10 w-full bg-transparent text-sm uppercase outline-none placeholder:text-muted-foreground"
            />
          </div>
        </form>

        {!plate ? (
          <EmptyState
            title="No vehicle selected"
            description="Search a number plate to load its live position and route history."
          />
        ) : vehicle.isLoading || trajectory.isLoading ? (
          <LoadingState label="Waiting for live data" />
        ) : (
          <div className="space-y-4 text-sm">
            <dl className="space-y-2">
              <Detail label="Vehicle Number" value={_nullishCoalesce(_optionalChain([current, 'optionalAccess', _6 => _6.plate]), () => ( plate))} mono />
              <Detail label="Current Camera" value={_nullishCoalesce(_optionalChain([current, 'optionalAccess', _7 => _7.camera_name]), () => ( null))} />
              <Detail
                label="Last Seen"
                value={_optionalChain([current, 'optionalAccess', _8 => _8.timestamp]) ? new Date(current.timestamp).toLocaleString() : null}
              />
            </dl>

            <div>
              <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Route History
              </h2>
              {points.length === 0 ? (
                <EmptyState
                  title="No trajectory available yet."
                  detail={trajectory.errorMessage}
                />
              ) : (
                <ol className="space-y-2 border-l border-border pl-4">
                  {points.map((p, i) => (
                    <li key={i} className="relative text-xs">
                      <span
                        className="absolute -left-[21px] top-1 size-2 rounded-full bg-accent"
                        aria-hidden="true"
                      />
                      <p className="font-medium">{_nullishCoalesce(p.camera_name, () => ( `Point ${i + 1}`))}</p>
                      <p className="text-muted-foreground">
                        {p.timestamp ? new Date(p.timestamp).toLocaleString() : "—"}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

function Detail({
  label,
  value,
  mono = false,
}



) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-secondary/50 px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={mono ? "font-mono text-sm" : "text-sm"}>{_nullishCoalesce(value, () => ( "Not available"))}</dd>
    </div>
  );
}
