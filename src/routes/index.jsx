 function _nullishCoalesce(lhs, rhsFn) { if (lhs != null) { return lhs; } else { return rhsFn(); } }import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";
import { Activity, ArrowUpRight, CarFront, Clapperboard, ShieldAlert } from "lucide-react";
import { api } from "@/services/api";
import { useApiQuery } from "@/hooks/useApiQuery";
import { useLiveSocket } from "@/hooks/useLiveSocket";
import { MapPanel } from "@/components/MapPanel";
import { AlertPanel } from "@/components/AlertPanel";
import { VehicleTable } from "@/components/VehicleTable";
import { PageHeader } from "@/components/PageHeader";
import { EmptyState } from "@/components/EmptyState";
import { ActivityTimeline } from "@/components/ActivityTimeline";


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — ANPR Traffic Command Center" },
      {
        name: "description",
        content:
          "Live city map with camera locations, vehicle detections and trajectory overlays from the ANPR engine.",
      },
      { property: "og:title", content: "Dashboard — ANPR Traffic Command Center" },
      {
        property: "og:description",
        content: "Live city map with camera locations, detections and trajectories.",
      },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const cameras = useApiQuery(["cameras"], api.getCameras);
  const vehiclesQuery = useApiQuery(["vehicles", "live"], api.getLiveVehicles);
  const alertsQuery = useApiQuery(["alerts"], api.getAlerts);
  const videoStatus = useApiQuery(["videos", "status"], api.getVideoStatus);
  const dashboardData = useApiQuery(["dashboard"], api.getDashboard);

  // Socket pushes are merged on top of the initial REST snapshot.
  const [liveVehicles, setLiveVehicles] = useState([]);
  const [liveAlerts, setLiveAlerts] = useState([]);

  useLiveSocket(
    useCallback((event) => {
      if (event.type === "vehicle_position") {
        const positions = Array.isArray(event.payload?.vehicles) ? event.payload.vehicles : [];
        setLiveVehicles(positions);
      } else if (event.type === "vehicle_detection") {
        setLiveVehicles((prev) => [event.payload, ...prev].slice(0, 100));
      }
      if (event.type === "alert") {
        const alert = event.payload;
        setLiveAlerts((prev) => [alert, ...prev].slice(0, 50));
      }
    }, []),
  );

  const vehicles = Array.from(
    new Map(
      [...(_nullishCoalesce(vehiclesQuery.data, () => ( []))), ...liveVehicles].map((vehicle) => [vehicle.plate, vehicle]),
    ).values(),
  );
  const alerts = [...liveAlerts, ...(_nullishCoalesce(alertsQuery.data, () => ( [])))];

  const criticalCount = alerts.filter((a) => a.severity === "critical").length;
  const onlineCameras = (_nullishCoalesce(cameras.data, () => ( []))).filter((c) => c.status !== "offline").length;

  const stats = [
    { label: "Cameras online", value: `${onlineCameras}/${(_nullishCoalesce(cameras.data, () => ( []))).length}` },
    { label: "Detections", value: vehicles.length },
    { label: "Active alerts", value: alerts.length },
    { label: "Critical", value: criticalCount, tone: criticalCount > 0 ? "text-destructive" : "" },
  ];

  const dashboardStats = useMemo(() => {
    const statusValue = videoStatus.data;
    const status = Array.isArray(statusValue)
      ? statusValue
      : Array.isArray(statusValue?.items)
        ? statusValue.items
        : [];
    const metrics = _nullishCoalesce(dashboardData.data, () => ( {}));
    const hasLiveData = status.length > 0 || Object.keys(metrics).length > 0;

    if (!hasLiveData) return [];

    return [
      {
        label: "Videos Uploaded Today",
        value: _nullishCoalesce(metrics.videos_uploaded_today, () => ( status.length )),
        icon: Clapperboard,
      },
      {
        label: "Videos Processing",
        value: _nullishCoalesce(metrics.videos_processing, () => ( status.filter((item) => item?.status === "Processing").length )),
        icon: Activity,
      },
      {
        label: "Completed Videos",
        value: _nullishCoalesce(metrics.completed_videos, () => ( status.filter((item) => item?.status === "Completed").length )),
        icon: ArrowUpRight,
      },
      {
        label: "Blacklisted Matches",
        value: _nullishCoalesce(metrics.blacklisted_matches, () => ( 0 )),
        icon: ShieldAlert,
      },
      {
        label: "Unique Vehicles",
        value: _nullishCoalesce(metrics.unique_vehicles, () => ( 0 )),
        icon: CarFront,
      },
      {
        label: "Cameras Analyzed",
        value: _nullishCoalesce(metrics.cameras_analyzed, () => ((_nullishCoalesce(cameras.data, () => ( []))).length)),
        icon: Activity,
      },
    ];
  }, [cameras.data, dashboardData.data, videoStatus.data]);

  const activityFeed = useMemo(() => {
    const backendActivity = _nullishCoalesce(dashboardData.data, () => ( {})).activity ?? [];
    return Array.isArray(backendActivity) ? backendActivity : [];
  }, [dashboardData.data]);

  return (
    <div className="space-y-3">
      <PageHeader
        eyebrow="Operations / Overview"
        title="Traffic Command Overview"
        subtitle="City-wide multi-camera ANPR trajectory tracking"
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="glass-panel px-3 py-2.5">
            <p className="data-label">{s.label}</p>
            <p className={`mt-1 font-mono text-xl font-semibold tabular-nums ${_nullishCoalesce(s.tone, () => ( ""))}`}>
              {s.value}
            </p>
          </div>
        ))}
      </div>

      {dashboardStats.length > 0 ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {dashboardStats.map((metric) => {
            const Icon = metric.icon;
            return (
              <div key={metric.label} className="glass-panel px-3 py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="data-label">{metric.label}</p>
                  <span className="grid size-7 place-items-center rounded-md border border-border bg-secondary/60 text-primary">
                    <Icon className="size-3.5" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-2 font-mono text-xl font-semibold tabular-nums">
                  {metric.value}
                </p>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="glass-panel">
          <EmptyState
            title="No dashboard metrics available yet."
            description="Once the backend returns recorded-video and blacklist data, these command-center cards will populate automatically."
          />
        </div>
      )}

      <div className="grid gap-3 xl:grid-cols-[1fr_340px]">
        <section
          aria-label="City map"
          className="glass-panel h-[420px] overflow-hidden md:h-[520px]"
        >
          <MapPanel cameras={_nullishCoalesce(cameras.data, () => ( []))} vehicles={vehicles} />
        </section>

        <section aria-label="Live alerts" className="glass-panel flex flex-col overflow-hidden">
          <div className="panel-head">
            <h2 className="data-label">Live Alerts</h2>
            <span className="font-mono text-[10px] text-muted-foreground/70">{alerts.length}</span>
          </div>
          <div className="max-h-[460px] flex-1 overflow-y-auto">
            <AlertPanel
              alerts={alerts}
              loading={alertsQuery.isLoading}
              detail={alertsQuery.errorMessage}
            />
          </div>
        </section>
      </div>

      <div className="grid gap-3 xl:grid-cols-[1fr_340px]">
        <section
          aria-label="Recent vehicle detections"
          className="glass-panel overflow-hidden"
        >
          <div className="panel-head">
            <h2 className="data-label">Recent Vehicle Detections</h2>
            <span className="font-mono text-[10px] text-muted-foreground/70">
              {vehicles.length} records
            </span>
          </div>
          <VehicleTable
            vehicles={vehicles}
            loading={vehiclesQuery.isLoading}
            detail={vehiclesQuery.errorMessage}
          />
        </section>

        <section aria-label="Activity timeline" className="glass-panel overflow-hidden">
          <div className="panel-head">
            <h2 className="data-label">Activity Timeline</h2>
          </div>
          {activityFeed.length === 0 ? (
            <EmptyState
              title="No recent activity."
              description="Command-center events appear here when the backend submits new detections or processing updates."
            />
          ) : (
            <div className="p-4">
              <ActivityTimeline items={activityFeed} />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
