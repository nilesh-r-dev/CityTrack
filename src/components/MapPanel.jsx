import { lazy, Suspense } from "react";
import { ClientOnly } from "@tanstack/react-router";
import { LoadingState } from "./LoadingState";


// Leaflet touches window at import time, so the map only loads in the browser.
const MapView = lazy(() => import("./MapView"));

/** Client-only wrapper around the Leaflet map. */
export function MapPanel(props) {
  const fallback = (
    <div className="grid size-full place-items-center scan-grid">
      <LoadingState label="Loading map" />
    </div>
  );
  return (
    <ClientOnly fallback={fallback}>
      <Suspense fallback={fallback}>
        <MapView {...props} />
      </Suspense>
    </ClientOnly>
  );
}

export default MapPanel;
