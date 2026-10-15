import { useEffect } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet-routing-machine";
import "leaflet-routing-machine/dist/leaflet-routing-machine.css";

export default function RoutePath({ points }) {
  const map = useMap();

  useEffect(() => {
    if (!points || points.length < 2) return;

    const routing = L.Routing.control({
      waypoints: points.map((p) => L.latLng(p.latitude, p.longitude)),
      router: L.Routing.osrmv1({
        serviceUrl: "https://router.project-osrm.org/route/v1",
      }),
      lineOptions: {
        styles: [
          {
            color: "#f8fafc",
            weight: 9,
            opacity: 0.9,
            pane: "trajectory",
          },
          {
            color: "#4c1d95",
            weight: 5,
            opacity: 1,
            pane: "trajectory",
          },
        ],
      },
      addWaypoints: false,
      draggableWaypoints: false,
      fitSelectedRoutes: false,
      show: false,
      createMarker: () => null,
    }).addTo(map);

    return () => map.removeControl(routing);
  }, [points, map]);

  return null;
}