import {
  MapContainer,
  TileLayer,
  useMap,
} from "react-leaflet";

import { useEffect } from "react";
import L from "leaflet";

import "leaflet/dist/leaflet.css";
import "leaflet.heat";

import { CameraMarker } from "./CameraMarker";
import { VehicleMarker } from "./VehicleMarker";

import "leaflet-routing-machine";
import "leaflet-routing-machine/dist/leaflet-routing-machine.css";

import RoutePath from "./RoutePath";
import { useAppSettings } from "@/hooks/useAppSettings";


/* =========================================
   FIT MAP TO ACTIVE POINTS
   ========================================= */

function FitBounds({ points }) {
  const map = useMap();

  useEffect(() => {
    if (!points || points.length === 0) {
      return;
    }

    if (points.length === 1) {
      map.setView(
        points[0],
        Math.max(map.getZoom(), 15)
      );

      return;
    }

    map.fitBounds(points, {
      padding: [48, 48],
    });
  }, [map, points]);

  return null;
}


/* =========================================
   TRAFFIC HEATMAP
   ========================================= */

function TrafficHeatmap({ points }) {
  const map = useMap();

  useEffect(() => {
    if (!points || points.length === 0) {
      console.warn("No traffic heatmap data");
      return;
    }

    const heatPoints = points
      .map((point) => {
        const latitude = Number(
          point.latitude ?? point.lat
        );

        const longitude = Number(
          point.longitude ?? point.lng
        );

        const intensity = Number(
          point.intensity ?? point.value ?? 0
        );

        return [
          latitude,
          longitude,
          intensity,
        ];
      })
      .filter(
        ([latitude, longitude, intensity]) =>
          Number.isFinite(latitude) &&
          Number.isFinite(longitude) &&
          Number.isFinite(intensity)
      );

    if (heatPoints.length === 0) {
      console.warn(
        "No valid traffic heatmap points"
      );

      return;
    }

    console.log(
      "🔥 Analytics heatmap points:",
      heatPoints.length
    );

    const heatLayer = L.heatLayer(
      heatPoints,
      {
        radius: 35,
        blur: 25,
        maxZoom: 18,
        minOpacity: 0.45,
        max: 1,
      }
    );

    heatLayer.addTo(map);

    return () => {
      map.removeLayer(heatLayer);
    };
  }, [map, points]);

  return null;
}


/* =========================================
   MAIN MAP
   ========================================= */

export function MapView({
  cameras = [],
  vehicles = [],
  heatmap = [],
  trajectory = null,
  center = [20.5937, 78.9629],
  zoom = 5,
  className,
}) {
  const settings = useAppSettings();


  /* =======================================
     CAMERAS
     ======================================= */

  const camerasToShow =
    settings.showOfflineCameras
      ? cameras
      : cameras.filter(
          (camera) =>
            camera.status !== "offline"
        );


  /* =======================================
     TRAJECTORY
     ======================================= */

  const route = settings.showTrajectory
    ? (trajectory?.points ?? []).map(
        (point) => [
          point.lat,
          point.lng,
        ]
      )
    : [];


  /* =======================================
     MAP FOCUS
     ======================================= */

  const focus = [
    ...(settings.autoFollowVehicle
      ? route
      : []),

    ...camerasToShow.map(
      (camera) => [
        camera.lat,
        camera.lng,
      ]
    ),

    ...(settings.autoFollowVehicle
      ? vehicles
          .filter(
            (vehicle) =>
              vehicle.lat != null &&
              vehicle.lng != null
          )
          .map(
            (vehicle) => [
              vehicle.lat,
              vehicle.lng,
            ]
          )
      : []),
  ];


  /* =======================================
     MAP
     ======================================= */

  return (
    <MapContainer
      center={center}
      zoom={zoom}
      scrollWheelZoom
      className={
        className ??
        "h-full min-h-[260px] w-full"
      }
      style={{
        height: "100%",
        width: "100%",
        minHeight: "260px",
      }}
    >

      {/* ===================================
          OPEN STREET MAP
          =================================== */}
      <TileLayer
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution="&copy; OpenStreetMap contributors"
      />

      <TileLayer
        url="http://127.0.0.1:8000/api/traffic/tile/{z}/{x}/{y}"
        opacity={1}
        tileSize={256}
        className="tomtom-traffic-layer"
        attribution="Traffic © TomTom"
      />

      {/* ===================================
          REAL TRAFFIC HEATMAP
          =================================== */}

      <TrafficHeatmap
        points={heatmap}
      />


      {/* ===================================
          CAMERAS
          =================================== */}

      {camerasToShow.map(
        (camera) => (
          <CameraMarker
            key={camera.id}
            camera={camera}
            showLabel={
              settings.mapLabels
            }
          />
        )
      )}


      {/* ===================================
          VEHICLES
          =================================== */}

      {vehicles.map(
        (vehicle, index) => (
          <VehicleMarker
            key={
              vehicle.id ??
              `${vehicle.plate}-${index}`
            }
            vehicle={vehicle}
          />
        )
      )}


      {/* ===================================
          VEHICLE TRAJECTORY
          =================================== */}

      {route.length > 1 ? (
        <RoutePath
          points={route.map(
            ([lat, lng]) => ({
              latitude: lat,
              longitude: lng,
            })
          )}
        />
      ) : null}


      {/* ===================================
          AUTO FIT MAP
          =================================== */}

      <FitBounds
        points={focus}
      />

    </MapContainer>
  );
}


export default MapView;