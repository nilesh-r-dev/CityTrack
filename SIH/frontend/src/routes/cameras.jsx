 function _nullishCoalesce(lhs, rhsFn) { if (lhs != null) { return lhs; } else { return rhsFn(); } } function _optionalChain(ops) { let lastAccessLHS = undefined; let value = ops[0]; let i = 1; while (i < ops.length) { const op = ops[i]; const fn = ops[i + 1]; i += 2; if ((op === 'optionalAccess' || op === 'optionalCall') && value == null) { return undefined; } if (op === 'access' || op === 'optionalAccess') { lastAccessLHS = value; value = fn(value); } else if (op === 'call' || op === 'optionalCall') { value = fn((...args) => value.call(lastAccessLHS, ...args)); lastAccessLHS = undefined; } } return value; }import { createFileRoute } from "@tanstack/react-router";
 import { useCallback, useState, lazy, Suspense } from "react";
 import { ClientOnly } from "@tanstack/react-router";
 import { useQueryClient } from "@tanstack/react-query";
 import { Cctv, Plus, X } from "lucide-react";
 import { api } from "@/services/api";
 import { useApiQuery } from "@/hooks/useApiQuery";
 import { useLiveSocket } from "@/hooks/useLiveSocket";
 import { CameraCard } from "@/components/CameraCard";
 import { Button } from "@/components/ui/button";
 import { Input } from "@/components/ui/input";
 import { EmptyState } from "@/components/EmptyState";
 import { LoadingState } from "@/components/LoadingState";
 import { PageHeader } from "@/components/PageHeader";

 const CameraLocationPicker = lazy(() => import("@/components/CameraLocationPicker"));


export const Route = createFileRoute("/cameras")({
  head: () => ({
    meta: [
      { title: "Cameras — ANPR Traffic Command Center" },
      {
        name: "description",
        content: "Camera fleet health, locations and last detection times across the city network.",
      },
      { property: "og:title", content: "Cameras — ANPR Traffic Command Center" },
      {
        property: "og:description",
        content: "Camera fleet health, locations and last detection times.",
      },
    ],
  }),
  component: CamerasPage,
});

function CamerasPage() {
  const camerasQuery = useApiQuery(["cameras"], api.getCameras);
  const queryClient = useQueryClient();
  const [statusUpdates, setStatusUpdates] = useState({});
  const [showAddForm, setShowAddForm] = useState(false);
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [editingCamera, setEditingCamera] = useState(null);
  const [position, setPosition] = useState(null);

  useLiveSocket(
    useCallback((event) => {
      if (event.type === "camera_status") {
        const payload = event.payload ;
        if (_optionalChain([payload, 'optionalAccess', _ => _.id])) setStatusUpdates((prev) => ({ ...prev, [payload.id]: payload.status }));
      }
    }, []),
  );

  const cameras = (_nullishCoalesce(camerasQuery.data, () => ( []))).map((c) => ({
    ...c,
    status: _nullishCoalesce(statusUpdates[c.id], () => ( c.status)),
  }));

  const handleAddCamera = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const name = String(formData.get("name") ?? "").trim();
    const location = String(formData.get("location") ?? "").trim();
    const lat = position?.lat;
    const lng = position?.lng;

    if (!name || !location || !Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setFormError("Enter the camera details and select its exact position on the map.");
      return;
    }

    setIsSaving(true);
    setFormError("");
    try {
      if (editingCamera) {
        api.updateUserCamera(editingCamera.id, { name, location, lat, lng });
      } else {
        api.addUserCamera({ name, location, lat, lng });
      }
      await queryClient.invalidateQueries({ queryKey: ["cameras"] });
      form.reset();
      setShowAddForm(false);
      setEditingCamera(null);
      setPosition(null);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Unable to save this camera.");
    } finally {
      setIsSaving(false);
    }
  };

  const editCamera = (camera) => {
    setEditingCamera(camera);
    setPosition({ lat: Number(camera.lat), lng: Number(camera.lng) });
    setFormError("");
    setShowAddForm(true);
  };

  const handleRemoveCamera = async (camera) => {
    if (!window.confirm(`Remove ${camera.name} from this browser's camera list?`)) return;
    try {
      api.deleteUserCamera(camera.id);
      await queryClient.invalidateQueries({ queryKey: ["cameras"] });
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Unable to remove this camera.");
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Insights / Fleet"
        title="Cameras"
        subtitle="Registered CCTV / ANPR nodes"
        actions={
          <Button
            type="button"
            onClick={() => {
              setFormError("");
              setShowAddForm((shown) => {
                if (shown) {
                  setEditingCamera(null);
                  setPosition(null);
                }
                return !shown;
              });
            }}
          >
            {showAddForm ? <X aria-hidden="true" /> : <Plus aria-hidden="true" />}
            {showAddForm ? "Cancel" : "Add camera"}
          </Button>
        }
      />

      {showAddForm ? (
        <section className="glass-panel p-4">
          <h2 className="mb-3 text-sm font-semibold">{editingCamera ? "Edit camera and location" : "Add a camera and location"}</h2>
          <form className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" onSubmit={handleAddCamera}>
            <label className="space-y-1 text-xs text-muted-foreground">
              Camera name
              <Input key={editingCamera?.id ?? "new-camera-name"} name="name" defaultValue={editingCamera?.name ?? ""} placeholder="e.g. Main Gate Camera" required maxLength={80} />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              Location description
              <Input key={editingCamera?.id ?? "new-camera-location"} name="location" defaultValue={editingCamera?.location ?? ""} placeholder="e.g. Main gate, Pune" required maxLength={120} />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              Latitude (decimal degrees)
              <Input
                name="latitude"
                type="number"
                value={position?.lat ?? ""}
                onChange={(event) => setPosition((previous) => ({
                  lat: event.target.value === "" ? null : Number(event.target.value),
                  lng: previous?.lng ?? null,
                }))}
                placeholder="Click the map to select"
                min="-90"
                max="90"
                step="any"
                required
              />
            </label>
            <label className="space-y-1 text-xs text-muted-foreground">
              Longitude (decimal degrees)
              <Input
                name="longitude"
                type="number"
                value={position?.lng ?? ""}
                onChange={(event) => setPosition((previous) => ({
                  lat: previous?.lat ?? null,
                  lng: event.target.value === "" ? null : Number(event.target.value),
                }))}
                placeholder="Click the map to select"
                min="-180"
                max="180"
                step="any"
                required
              />
            </label>
            <div className="space-y-2 sm:col-span-2 xl:col-span-4">
              <p className="text-xs text-muted-foreground">
                Tap or click the exact road or building to place the camera pin. The purple marker and coordinates update to that spot; select Save camera to apply it.
              </p>
              <ClientOnly fallback={<div className="h-64 rounded-md border border-border bg-secondary/40" />}>
                <Suspense fallback={<div className="h-64 rounded-md border border-border bg-secondary/40" />}>
                  <CameraLocationPicker position={position} onChange={setPosition} />
                </Suspense>
              </ClientOnly>
            </div>
            <div className="flex flex-wrap items-center gap-3 sm:col-span-2 xl:col-span-4">
              <Button type="submit" disabled={isSaving}>
                <Plus aria-hidden="true" />
                {isSaving ? "Saving..." : editingCamera ? "Save changes" : "Save camera"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowAddForm(false);
                  setEditingCamera(null);
                  setPosition(null);
                  setFormError("");
                }}
              >
                Cancel
              </Button>
            </div>
            {formError ? (
              <p role="alert" className="text-sm text-destructive sm:col-span-2 xl:col-span-4">
                {formError}
              </p>
            ) : null}
          </form>
        </section>
      ) : null}

      <section className="glass-panel p-4">
        {camerasQuery.isLoading ? (
          <LoadingState label="Waiting for camera data" />
        ) : cameras.length === 0 ? (
          <EmptyState
            icon={Cctv}
            title="No cameras available."
            description="Registered cameras appear here once the backend returns them."
            detail={camerasQuery.errorMessage}
          />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {cameras.map((camera) => (
              <CameraCard
                key={camera.id}
                camera={camera}
                onEdit={camera.id.startsWith("USER_CAM_") ? () => editCamera(camera) : undefined}
                onRemove={camera.id.startsWith("USER_CAM_") ? () => handleRemoveCamera(camera) : undefined}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
