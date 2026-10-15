 function _nullishCoalesce(lhs, rhsFn) { if (lhs != null) { return lhs; } else { return rhsFn(); } } function _optionalChain(ops) { let lastAccessLHS = undefined; let value = ops[0]; let i = 1; while (i < ops.length) { const op = ops[i]; const fn = ops[i + 1]; i += 2; if ((op === 'optionalAccess' || op === 'optionalCall') && value == null) { return undefined; } if (op === 'access' || op === 'optionalAccess') { lastAccessLHS = value; value = fn(value); } else if (op === 'call' || op === 'optionalCall') { value = fn((...args) => value.call(lastAccessLHS, ...args)); lastAccessLHS = undefined; } } return value; }import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { Cctv } from "lucide-react";
import { api } from "@/services/api";
import { useApiQuery } from "@/hooks/useApiQuery";
import { useLiveSocket } from "@/hooks/useLiveSocket";
import { CameraCard } from "@/components/CameraCard";
import { EmptyState } from "@/components/EmptyState";
import { LoadingState } from "@/components/LoadingState";
import { PageHeader } from "@/components/PageHeader";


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
  const [statusUpdates, setStatusUpdates] = useState({});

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

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Insights / Fleet"
        title="Cameras"
        subtitle="Registered CCTV / ANPR nodes"
      />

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
              <CameraCard key={camera.id} camera={camera} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
