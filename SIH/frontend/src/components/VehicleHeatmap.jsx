import { useEffect } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet.heat";

const API_URL =
  import.meta.env.VITE_API_BASE_URL ||
  "http://127.0.0.1:8000";

export default function VehicleHeatmap() {
  const map = useMap();

  useEffect(() => {
    let heatLayer = null;
    let cancelled = false;

    const loadTraffic = async () => {
      try {
        console.log("Loading TomTom traffic...");

        const response = await fetch(
          `${API_URL}/api/traffic/point?latitude=18.5204&longitude=73.8567`
        );

        if (!response.ok) {
          throw new Error(
            `Traffic API returned ${response.status}`
          );
        }

        const result = await response.json();

        if (cancelled) return;

        console.log("Traffic response:", result);

        const traffic = result.traffic;

        if (!traffic || !traffic.coordinates?.length) {
          console.warn("No traffic coordinates received");
          return;
        }

        const intensity = Number(traffic.intensity ?? 0.5);

        const heatPoints = traffic.coordinates
          .map((point) => [
            Number(point.latitude),
            Number(point.longitude),
            intensity,
          ])
          .filter(
            (point) =>
              Number.isFinite(point[0]) &&
              Number.isFinite(point[1]) &&
              Number.isFinite(point[2])
          );

        console.log(
          "Valid heatmap points:",
          heatPoints.length
        );

        if (!heatPoints.length) {
          console.warn("No valid heatmap points");
          return;
        }

        heatLayer = L.heatLayer(heatPoints, {
          radius: 35,
          blur: 25,
          maxZoom: 18,
          minOpacity: 0.45,
          max: 1.0,
        });

        heatLayer.addTo(map);

        console.log("🔥 Heatmap added");

        // Move map to Pune traffic area
        map.setView(
          [18.5204, 73.8567],
          13
        );

      } catch (error) {
        console.error(
          "Failed to load TomTom traffic:",
          error
        );
      }
    };

    loadTraffic();

    return () => {
      cancelled = true;

      if (heatLayer) {
        map.removeLayer(heatLayer);
      }
    };
  }, [map]);

  return null;
}