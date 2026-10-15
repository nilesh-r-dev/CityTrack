import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Search, ShieldAlert } from "lucide-react";

import { BlacklistForm } from "@/components/BlacklistForm";
import { BlacklistTable } from "@/components/BlacklistTable";
import { VehicleSearchCard } from "@/components/VehicleSearchCard";
import { MapPanel } from "@/components/MapPanel";
import { EmptyState } from "@/components/EmptyState";
import { PageHeader } from "@/components/PageHeader";
import { useApiQuery } from "@/hooks/useApiQuery";
import { api } from "@/services/api";

const EMPTY_FORM = {
  vehicleNumber: "",
  ownerName: "",
  vehicleType: "Car",
  reason: "",
  severity: "warning",
  notes: "",
};

export function BlacklistedVehiclesPage() {
  const [searchInput, setSearchInput] = useState("");
  const [searchResult, setSearchResult] = useState(null);
  const [searchStatus, setSearchStatus] = useState("idle");
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const queryClient = useQueryClient();

  const blacklistQuery = useApiQuery(["blacklist"], api.getBlacklist);
  const camerasQuery = useApiQuery(["cameras"], api.getCameras);
  const cameras = camerasQuery.data ?? [];
  const entries = (blacklistQuery.data ?? []).map((entry) => {
    const severity = entry.severity ?? entry.priority ?? "normal";
    return {
      id: entry.id,
      vehicleNumber: entry.vehicle_number ?? entry.vehicleNumber ?? entry.plate,
      ownerName: entry.owner_name ?? entry.ownerName ?? "—",
      vehicleType: entry.vehicle_type ?? entry.vehicleType ?? "Car",
      reason: entry.reason ?? "Inspection",
      severity,
      priority: entry.priority ?? severity,
      notes: entry.notes ?? "",
      status: entry.status ?? "Active",
      lastSeen: entry.lastSeen ?? entry.last_seen,
    };
  });

  const handleAddVehicle = async (newEntry) => {
    const severity = newEntry.severity || "warning";
    setIsSaving(true);
    setFormError("");
    try {
      await api.createBlacklistVehicle({
        vehicle_number: newEntry.vehicleNumber.trim().toUpperCase(),
        owner_name: newEntry.ownerName || "—",
        vehicle_type: newEntry.vehicleType,
        reason: newEntry.reason || "Inspection",
        severity,
        priority: severity,
        notes: newEntry.notes || "",
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["blacklist"] }),
        queryClient.invalidateQueries({ queryKey: ["alerts"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
      return true;
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Unable to add this vehicle to the blacklist.");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setFormError("");
    try {
      const result = await api.deleteBlacklistVehicle(id);
      if (result.ok === false) {
        throw new Error("The blacklist entry could not be found on the server.");
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["blacklist"] }),
        queryClient.invalidateQueries({ queryKey: ["alerts"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Unable to remove this vehicle from the blacklist.");
    }
  };

  const handleSearch = async (event) => {
    event.preventDefault();
    const plate = searchInput.trim().toUpperCase();
    if (!plate) {
      setSearchResult(null);
      setSearchStatus("idle");
      return;
    }

    try {
      const result = await api.searchVehicle(plate);
      setSearchResult(result && result.plate ? result : null);
      setSearchStatus(result && result.plate ? "found" : "not-found");
    } catch {
      setSearchResult(null);
      setSearchStatus("not-found");
    }
  };

  const mapVehicles = useMemo(() => {
    if (!searchResult || searchResult.lat == null || searchResult.lng == null) return [];
    return [{
      id: searchResult.id || searchResult.plate,
      plate: searchResult.plate,
      camera_name: searchResult.camera_name,
      timestamp: searchResult.timestamp,
      lat: searchResult.lat,
      lng: searchResult.lng,
      status: "detected",
    }];
  }, [searchResult]);

  const trajectory = useMemo(() => {
    if (!searchResult || !Array.isArray(searchResult.points)) return null;
    return {
      plate: searchResult.plate,
      points: searchResult.points,
    };
  }, [searchResult]);

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Operations / Blacklist"
        title="Blacklisted Vehicles"
        subtitle="Police registry for restricted vehicles and repeat offenders"
      />

      <div className="grid gap-4 lg:grid-cols-[420px_minmax(0,1fr)]">
        <div className="space-y-4 min-w-0">
          <BlacklistForm onSubmit={handleAddVehicle} initialValues={EMPTY_FORM} isSaving={isSaving} />
          {formError ? (
            <p role="alert" className="text-sm text-destructive">{formError}</p>
          ) : null}

          <section className="glass-panel overflow-hidden">
            <div className="panel-head">
              <h2 className="data-label">Search detection</h2>
            </div>
            <form role="search" onSubmit={handleSearch} className="p-4">
              <label htmlFor="blacklist-search" className="text-xs font-medium text-muted-foreground">
                Vehicle Number
              </label>
              <div className="mt-2 flex items-center gap-2 rounded-lg border border-input bg-secondary/60 px-3 py-2 focus-within:border-ring">
                <Search className="size-4 text-muted-foreground" aria-hidden="true" />
                <input
                  id="blacklist-search"
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  placeholder="MH12AB1234"
                  className="w-full bg-transparent text-sm uppercase outline-none placeholder:text-muted-foreground"
                />
              </div>
              <button
                type="submit"
                className="mt-3 inline-flex items-center justify-center rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Search vehicle
              </button>
            </form>
          </section>

          <VehicleSearchCard
            result={searchResult}
            notFound={searchStatus === "not-found"}
            emptyState={
              <EmptyState
                icon={ShieldAlert}
                title="No detection found."
                description="Vehicle detections appear here when the ANPR engine identifies a matching plate."
              />
            }
          />
        </div>

        <div className="glass-panel overflow-hidden">
          <div className="panel-head">
            <h2 className="data-label">Map view</h2>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
              {mapVehicles.length ? "Tracking" : "Standby"}
            </span>
          </div>
          <div className="h-[300px] w-full min-h-[300px] sm:h-[360px] lg:h-[420px]">
            <MapPanel
              cameras={cameras}
              vehicles={mapVehicles}
              trajectory={trajectory}
            />
          </div>
        </div>
      </div>

      <section className="glass-panel overflow-hidden">
        <div className="panel-head">
          <h2 className="data-label">Blacklist registry</h2>
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-foreground">
            {entries.length} records
          </span>
        </div>
        <BlacklistTable
          entries={entries}
          emptyTitle="No blacklisted vehicles registered."
          emptyDescription={blacklistQuery.errorMessage ?? "Add a vehicle to block repeat detections and route alerts."}
          onDelete={handleDelete}
        />
      </section>
    </div>
  );
}

export default BlacklistedVehiclesPage;
