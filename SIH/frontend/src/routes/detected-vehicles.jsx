import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CarFront, Search, ShieldPlus, Trash2 } from "lucide-react";
import { api } from "@/services/api";
import { useApiQuery } from "@/hooks/useApiQuery";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { PageHeader } from "@/components/PageHeader";
import { useAppSettings } from "@/hooks/useAppSettings";

const DETECTED_DELETE_STORAGE_KEY = "city-track-detected-vehicle-deletions-v2";

const getDeletedDetectionIds = () => {
  if (typeof window === "undefined") return [];
  try {
    const stored = window.localStorage.getItem(DETECTED_DELETE_STORAGE_KEY);
    const parsed = stored ? JSON.parse(stored) : [];
    return Array.isArray(parsed) ? parsed.filter((value) => typeof value === "string") : [];
  } catch {
    return [];
  }
};

const getDetectionId = (detection, fallback = "unknown") => {
  return JSON.stringify([
    detection?.id ?? fallback,
    detection?.plate ?? "unknown",
    detection?.timestamp ?? "",
    detection?.video_name ?? "",
    detection?.camera_id ?? detection?.camera_name ?? "",
    detection?.confidence ?? "",
  ]);
};

export const Route = createFileRoute("/detected-vehicles")({
  head: () => ({
    meta: [
      { title: "Detected Vehicles — ANPR Traffic Command Center" },
      {
        name: "description",
        content: "View every vehicle detection recorded by the ANPR system.",
      },
    ],
  }),
  component: DetectedVehiclesPage,
});

function DetectedVehiclesPage() {
  const detectionsQuery = useApiQuery(["vehicles", "detected"], api.getDetectedVehicles);
  const settings = useAppSettings();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [deletedDetectionIds, setDeletedDetectionIds] = useState(getDeletedDetectionIds);
  const [blacklistError, setBlacklistError] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(DETECTED_DELETE_STORAGE_KEY, JSON.stringify(deletedDetectionIds));
  }, [deletedDetectionIds]);

  const detections = useMemo(() => {
    const query = search.trim().toUpperCase();
    return [...(detectionsQuery.data ?? [])]
      .filter((detection) => {
        const detectionId = getDetectionId(detection, String(detection.plate ?? "unknown"));
        if (deletedDetectionIds.includes(detectionId)) return false;
        if (!query) return true;
        return [
          detection.plate,
          detection.camera_name,
          detection.camera_id,
          detection.video_name,
          detection.area,
        ]
          .filter(Boolean)
          .some((value) => String(value).toUpperCase().includes(query));
      })
      .sort((left, right) => {
        const leftTime = Date.parse(left.timestamp);
        const rightTime = Date.parse(right.timestamp);
        return (Number.isFinite(rightTime) ? rightTime : 0) - (Number.isFinite(leftTime) ? leftTime : 0);
      });
  }, [deletedDetectionIds, detectionsQuery.data, search]);

  const uniqueVehicles = new Set(
    detections
      .map((detection) => detection.plate)
      .filter((plate) => plate !== "Plate unavailable"),
  ).size;
  const cellPadding = settings.density === "comfortable" ? "px-3 py-3" : "px-3 py-2";

  const handleDeleteDetection = (detection, fallback = 0) => {
    const detectionId = getDetectionId(detection, String(fallback));
    setDeletedDetectionIds((current) => (current.includes(detectionId) ? current : [...current, detectionId]));
  };

  const handleAddToBlacklist = async (detection) => {
    const plate = String(detection?.plate ?? "").trim().toUpperCase();
    if (!plate || plate === "PLATE UNAVAILABLE") return;

    const nextEntry = {
      id: `${plate}-${Date.now()}`,
      vehicleNumber: plate,
      ownerName: "—",
      vehicleType: detection?.vehicle_type ?? "Car",
      reason: "Manual blacklist entry from detected vehicles",
      severity: "warning",
      priority: "warning",
      notes: "Saved from detected vehicle history.",
      status: "Active",
      lastSeen: detection?.timestamp ?? new Date().toISOString(),
    };

    try {
      await api.createBlacklistVehicle({
        vehicle_number: nextEntry.vehicleNumber,
        owner_name: nextEntry.ownerName,
        vehicle_type: nextEntry.vehicleType,
        reason: nextEntry.reason,
        severity: nextEntry.severity,
        priority: nextEntry.priority,
        notes: nextEntry.notes,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["blacklist"] }),
        queryClient.invalidateQueries({ queryKey: ["alerts"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      setBlacklistError("");
    } catch (error) {
      setBlacklistError(error instanceof Error ? error.message : "Unable to add this vehicle to the blacklist.");
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Operations / Detection History"
        title="Detected Vehicles"
        subtitle="All vehicle detection events recorded by the ANPR system"
      />
      {blacklistError ? (
        <p role="alert" className="text-sm text-destructive">{blacklistError}</p>
      ) : null}

      <section className="glass-panel space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-6">
            <Metric label="Detection events" value={detections.length} />
            <Metric label="Unique vehicles" value={uniqueVehicles} />
          </div>
          <label className="flex min-w-[min(100%,18rem)] items-center gap-2 rounded-lg border border-input bg-secondary/60 px-3 focus-within:border-ring">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="sr-only">Search detections</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search plate, camera, video, or location"
              className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </label>
        </div>

        {detectionsQuery.isLoading ? (
          <LoadingState label="Loading detected vehicles" />
        ) : detections.length === 0 ? (
          <EmptyState
            icon={CarFront}
            title={search ? "No detections match your search." : "No vehicles have been detected yet."}
            description={search ? "Try another plate, camera, video, or location." : "Vehicle detections will appear here after video analysis."}
            detail={detectionsQuery.errorMessage}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse text-[13px]">
              <caption className="sr-only">All detected vehicle events, newest first</caption>
              <thead>
                <tr className="bg-secondary/40 text-left">
                  <th scope="col" className="data-label px-3 py-2">Number Plate</th>
                  <th scope="col" className="data-label px-3 py-2">Camera</th>
                  <th scope="col" className="data-label px-3 py-2">Video</th>
                  <th scope="col" className="data-label px-3 py-2">Location</th>
                  <th scope="col" className="data-label px-3 py-2">Vehicle Type</th>
                  <th scope="col" className="data-label px-3 py-2">Confidence</th>
                  <th scope="col" className="data-label px-3 py-2">Measured Speed</th>
                  <th scope="col" className="data-label px-3 py-2">Detected At</th>
                  <th scope="col" className="data-label px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {detections.map((detection, index) => (
                  <tr
                    key={getDetectionId(detection, String(index))}
                    className="border-t border-border transition-colors hover:bg-secondary/40"
                  >
                    <td className={`${cellPadding} font-mono font-semibold tracking-tight`}>{detection.plate}</td>
                    <td className={`${cellPadding} text-muted-foreground`}>{detection.camera_name ?? detection.camera_id ?? "—"}</td>
                    <td className={`${cellPadding} text-muted-foreground`}>{detection.video_name ?? "—"}</td>
                    <td className={`${cellPadding} text-muted-foreground`}>{detection.area ?? "—"}</td>
                    <td className={`${cellPadding} text-muted-foreground`}>{detection.vehicle_type ?? "—"}</td>
                    <td className={`${cellPadding} font-mono tabular-nums`}>
                      {detection.confidence == null ? "—" : `${(detection.confidence * 100).toFixed(1)}%`}
                    </td>
                    <td className={`${cellPadding} font-mono tabular-nums`}>
                      {detection.speed_kmh == null ? "—" : `${detection.speed_kmh.toFixed(1)} km/h`}
                    </td>
                    <td className={`${cellPadding} font-mono text-[11px] text-muted-foreground`}>
                      {detection.timestamp
                        ? new Date(detection.timestamp).toLocaleString(undefined, { hour12: settings.timeFormat === "12h" })
                        : "—"}
                    </td>
                    <td className={`${cellPadding}`}>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleAddToBlacklist(detection)}
                          className="rounded border border-border bg-secondary/60 p-1.5 text-primary hover:bg-primary/10"
                          aria-label={`Add ${detection.plate} to blacklist`}
                          title="Add to blacklist"
                        >
                          <ShieldPlus className="size-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDetection(detection, index)}
                          className="rounded border border-border bg-secondary/60 p-1.5 text-destructive hover:bg-destructive/10"
                          aria-label={`Delete ${detection.plate}`}
                          title="Delete detection"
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
        )}
        {!detectionsQuery.isLoading && detectionsQuery.data?.length > 0 ? (
          <p className="text-right text-xs text-muted-foreground">
            Showing {detections.length} of {detectionsQuery.data.length} detection events
          </p>
        ) : null}
      </section>
    </div>
  );
}

function Metric({ label, value }) {
  return (
    <div>
      <p className="data-label">{label}</p>
      <p className="mt-1 font-mono text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}
