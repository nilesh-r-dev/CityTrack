 function _nullishCoalesce(lhs, rhsFn) { if (lhs != null) { return lhs; } else { return rhsFn(); } } function _optionalChain(ops) { let lastAccessLHS = undefined; let value = ops[0]; let i = 1; while (i < ops.length) { const op = ops[i]; const fn = ops[i + 1]; i += 2; if ((op === 'optionalAccess' || op === 'optionalCall') && value == null) { return undefined; } if (op === 'access' || op === 'optionalAccess') { lastAccessLHS = value; value = fn(value); } else if (op === 'call' || op === 'optionalCall') { value = fn((...args) => value.call(lastAccessLHS, ...args)); lastAccessLHS = undefined; } } return value; }import { createFileRoute } from "@tanstack/react-router";
import { BarChart3 } from "lucide-react";
import { api } from "@/services/api";
import { useApiQuery } from "@/hooks/useApiQuery";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { PageHeader } from "@/components/PageHeader";
import { ChartCard } from "@/components/ChartCard";
import { MapPanel } from "@/components/MapPanel";

export const Route = createFileRoute("/analytics")({
  head: () => ({
    meta: [
      { title: "Analytics — ANPR Traffic Command Center" },
      {
        name: "description",
        content: "Traffic density, camera-wise vehicle counts and hourly trends from ANPR data.",
      },
      { property: "og:title", content: "Analytics — ANPR Traffic Command Center" },
      {
        property: "og:description",
        content: "Traffic density, camera-wise counts and hourly traffic trends.",
      },
    ],
  }),
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const analytics = useApiQuery(["analytics"], api.getAnalytics);
  const cameras = useApiQuery(["cameras"], api.getCameras);
  const data = analytics.data;

  const hasData =
    (data?.traffic_density?.length ?? 0) > 0 ||
    (data?.camera_counts?.length ?? 0) > 0 ||
    (data?.hourly_trend?.length ?? 0) > 0 ||
    (data?.origin_destination?.length ?? 0) > 0 ||
    (data?.heatmap?.length ?? 0) > 0;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Insights / Analytics"
        title="Analytics"
        subtitle="Computed from backend detection records"
      />

      {analytics.isLoading ? (
        <section className="glass-panel p-4">
          <LoadingState label="Waiting for analytics data" />
        </section>
      ) : !hasData ? (
        <section className="glass-panel p-4">
          <EmptyState
            icon={BarChart3}
            title="No analytics available."
            description="Charts render as soon as the backend returns aggregated traffic data."
            detail={analytics.errorMessage}
          />
        </section>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <section className="glass-panel p-3">
              <p className="data-label">Average Speed</p>
              <p className="mt-1 font-mono text-xl font-semibold">{data?.average_speed_kmh ?? 0} <span className="text-xs text-muted-foreground">km/h</span></p>
            </section>
            <section className="glass-panel p-3">
              <p className="data-label">Origin-Destination Pairs</p>
              <p className="mt-1 font-mono text-xl font-semibold">{data?.origin_destination?.length ?? 0}</p>
            </section>
            <section className="glass-panel p-3">
              <p className="data-label">Congestion Bottlenecks</p>
              <p className="mt-1 font-mono text-xl font-semibold">{data?.congestion_bottlenecks?.length ?? 0}</p>
            </section>
          </div>
          {(data?.heatmap?.length ?? 0) > 0 && (
            <section className="glass-panel h-[360px] overflow-hidden">
              <div className="panel-head"><h2 className="data-label">Camera Traffic Heatmap</h2></div>
              <MapPanel cameras={cameras.data ?? []} heatmap={data.heatmap} center={[18.5204, 73.8567]} zoom={14} />
            </section>
          )}
          <div className="grid gap-3 xl:grid-cols-2">
            {(data?.traffic_density?.length ?? 0) > 0 && (
              <ChartCard title="Traffic Density" type="bar" data={data.traffic_density} />
            )}
            {(data?.camera_counts?.length ?? 0) > 0 && (
              <ChartCard title="Camera-wise Vehicle Count" type="bar" data={data.camera_counts} />
            )}
            {(data?.hourly_trend?.length ?? 0) > 0 && (
              <ChartCard title="Hourly Traffic Trend" type="line" data={data.hourly_trend} className="xl:col-span-2" />
            )}
            {(data?.origin_destination?.length ?? 0) > 0 && (
              <ChartCard title="Origin-Destination Movements" type="bar" data={data.origin_destination} />
            )}
          </div>
          {(data?.congestion_bottlenecks?.length ?? 0) > 0 && (
            <section className="glass-panel overflow-hidden">
              <div className="panel-head"><h2 className="data-label">Congestion Bottlenecks</h2></div>
              <div className="divide-y divide-border">
                {data.congestion_bottlenecks.map((item) => (
                  <div key={item.road_segment_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                    <span>{item.label}</span>
                    <span className="font-mono text-muted-foreground">{item.vehicle_count} vehicles / {item.average_speed_kmh} km/h</span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
