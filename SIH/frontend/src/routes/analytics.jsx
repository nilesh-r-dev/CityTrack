
import { createFileRoute } from "@tanstack/react-router";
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
      { title: "Traffic Analytics - ANPR Traffic Command Center" },
      {
        name: "description",
        content: "Camera-wise counts, hourly traffic and road analytics.",
      },
    ],
  }),
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const analytics = useApiQuery(["analytics"], api.getAnalytics);
  const cameras = useApiQuery(["cameras"], api.getCameras);
  const data = analytics.data;

  const cameraCounts = data?.camera_counts ?? [];
  const hourlyTrend = data?.hourly_trend ?? [];
  const trafficDensity = data?.traffic_density ?? [];
  const heatmap = data?.heatmap ?? [];
  const bottlenecks = data?.congestion_bottlenecks ?? [];
  const trafficVolume5min = data?.traffic_volume_5min ?? [];

  const peakHour = hourlyTrend.reduce(
    (peak, item) => item.value > peak.value ? item : peak,
    { label: "N/A", value: 0 }
  );

  const validSpeed =
    Number.isFinite(data?.average_speed_kmh) &&
    data.average_speed_kmh > 0 &&
    data.average_speed_kmh <= 160;

  
const validRoutes = (data?.od_analysis ?? [])
  .filter((item) => item && item.origin && item.destination)
  .map((item) => ({
    label: `${item.origin} → ${item.destination}`,
    value: Number(item.vehicle_count) || 0,
  }))
  .filter((item) => item.value > 0);


  
const congestionChart =
  bottlenecks.length > 0
    ? bottlenecks.map((item) => ({
        label: item.label,
        value: Number(item.vehicle_count) || 0,
      }))
    : trafficDensity.map((item) => ({
        label: item.label,
        value: Number(item.value) || 0,
      }));


  const hasData =
    cameraCounts.length > 0 ||
    hourlyTrend.some((item) => item.value > 0) ||
    trafficDensity.length > 0 ||
    heatmap.length > 0;

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Insights / Analytics"
        title="Traffic Analytics"
        subtitle="Analytics generated from backend detection records"
      />

      {analytics.isLoading ? (
        <section className="glass-panel p-4">
          <LoadingState label="Loading backend analytics" />
        </section>
      ) : analytics.errorMessage ? (
        <section className="glass-panel p-4">
          <EmptyState
            icon={BarChart3}
            title="Analytics could not be loaded"
            description="Check that the integrated backend is running on port 8204."
            detail={analytics.errorMessage}
          />
        </section>
      ) : !hasData ? (
        <section className="glass-panel p-4">
          <EmptyState
            icon={BarChart3}
            title="No analytics available"
            description="Process videos and save detection events to generate charts."
          />
        </section>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <section className="glass-panel p-3">
              <p className="data-label">Peak Recorded Hour</p>
              <p className="mt-2 font-mono text-2xl font-semibold">
                {peakHour.value > 0 ? peakHour.label : "N/A"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {peakHour.value} events in that hour bucket
              </p>
            </section>

            <section className="glass-panel p-3">
              <p className="data-label">Cameras With Events</p>
              <p className="mt-2 font-mono text-2xl font-semibold">
                {cameraCounts.filter((item) => item.value > 0).length}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Cameras represented in the event data
              </p>
            </section>

            <section className="glass-panel p-3">
              <p className="data-label">Average Speed</p>
              <p className="mt-2 font-mono text-2xl font-semibold">
                {validSpeed
                  ? `${data.average_speed_kmh} km/h`
                  : "Unavailable"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {validSpeed
                  ? "Backend-calculated estimate"
                  : "Speed requires validation"}
              </p>
            </section>
          </div>

          {heatmap.length > 0 && (
            <section className="glass-panel h-[360px] overflow-hidden">
              <div className="panel-head">
                <h2 className="data-label">Camera Traffic Heatmap</h2>
              </div>
              <MapPanel
                cameras={cameras.data ?? []}
                heatmap={heatmap}
                center={[18.5204, 73.8567]}
                zoom={14}
              />
            </section>
          )}

          <div className="grid gap-3 xl:grid-cols-2">
            {cameraCounts.length > 0 && (
              <ChartCard
                title="Vehicle Events by Camera"
                type="bar"
                data={cameraCounts}
              />
            )}

            {hourlyTrend.some((item) => item.value > 0) && (
              <ChartCard
                title="Events by Hour of Day"
                type="line"
                data={hourlyTrend}
              />
            )}

            {trafficVolume5min.length > 0 && (
              <ChartCard
              title="Traffic Volume — 5-Minute Windows"
              type="bar"
              data={trafficVolume5min}
            />
            )}

            {trafficDensity.length > 0 && (
              <ChartCard
                title="Traffic Density / Segment Counts"
                type="bar"
                data={trafficDensity}
              />
            )}

            
{validRoutes.length > 0 && (
  <ChartCard
    title="Origin–Destination Vehicle Counts"
    type="bar"
    data={validRoutes}
  />
)}


            
{congestionChart.length > 0 && (
  <ChartCard
    title={
      bottlenecks.length > 0
        ? "Validated Congestion by Segment"
        : "Road Segment Traffic Volume (Congestion Proxy)"
    }
    type="bar"
    data={congestionChart}
  />
)}

          </div>

          
{validRoutes.length === 0 && (
  <p className="px-1 text-xs text-muted-foreground">
    No origin–destination records are available yet.
  </p>
)}


          
{bottlenecks.length === 0 && (
  <p className="px-1 text-xs text-muted-foreground">
    Congestion is not yet validated. The chart uses traffic volume
    as a proxy until reliable congestion measurements are available.
  </p>
)}

        </div>
      )}
    </div>
  );
}
