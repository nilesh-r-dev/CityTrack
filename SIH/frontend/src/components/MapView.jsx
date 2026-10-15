import {
  MapContainer,
  Pane,
  TileLayer,
  useMap,
} from "react-leaflet";

import { useEffect, useRef } from "react";
import L from "leaflet";

import "leaflet/dist/leaflet.css";
import "leaflet.heat";

import { CameraMarker } from "./CameraMarker";
import { VehicleMarker } from "./VehicleMarker";

import "leaflet-routing-machine";
import "leaflet-routing-machine/dist/leaflet-routing-machine.css";

import RoutePath from "./RoutePath";
import { useAppSettings } from "@/hooks/useAppSettings";

const TRAFFIC_API_BASE_URL = (
  import.meta.env.VITE_TRACK4_API_BASE_URL ||
  "http://127.0.0.1:8000"
).replace(/\/+$/, "");

/* =========================================
   FIT MAP TO ACTIVE POINTS
   ========================================= */

function MapCameraFocus({ cameraPoints, cameraSignature, vehicles, autoFollow }) {
  const map = useMap();
  const previousCameraSignature = useRef("");
  const userHasMovedMap = useRef(false);
  const isFittingCameras = useRef(false);

  useEffect(() => {
    const markMapAsUserControlled = () => {
      if (!isFittingCameras.current) userHasMovedMap.current = true;
    };
    map.on("dragstart", markMapAsUserControlled);
    map.on("zoomstart", markMapAsUserControlled);

    return () => {
      map.off("dragstart", markMapAsUserControlled);
      map.off("zoomstart", markMapAsUserControlled);
    };
  }, [map]);

  useEffect(() => {
    if (!cameraSignature || cameraSignature === previousCameraSignature.current) return;
    previousCameraSignature.current = cameraSignature;
    if (cameraPoints.length === 0) return;

    isFittingCameras.current = true;
    if (cameraPoints.length === 1) {
      map.setView(cameraPoints[0], Math.max(map.getZoom(), 15), { animate: false });
    } else {
      map.fitBounds(cameraPoints, {
        padding: [48, 48],
        animate: false,
      });
    }
    window.setTimeout(() => {
      isFittingCameras.current = false;
    }, 0);
  }, [cameraPoints, cameraSignature, map]);

  useEffect(() => {
    if (userHasMovedMap.current || !autoFollow || vehicles.length !== 1) return;
    const vehicle = vehicles[0];
    const lat = Number(vehicle.lat ?? vehicle.latitude);
    const lng = Number(vehicle.lng ?? vehicle.longitude);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      return;
    }

    map.panTo([lat, lng], { animate: false });
  }, [autoFollow, map, vehicles]);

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
  center = [18.5204, 73.8567],
  zoom = 12,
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

  const cameraPoints = camerasToShow
    .map((camera) => [Number(camera.lat), Number(camera.lng)])
    .filter(
      ([lat, lng]) =>
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180,
    );
  const cameraSignature = cameraPoints
    .map(([lat, lng]) => `${lat},${lng}`)
    .join("|");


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

      <Pane name="trafficFlow" style={{ zIndex: 450 }}>
        <TileLayer
          url={`${TRAFFIC_API_BASE_URL}/api/traffic/tile/{z}/{x}/{y}`}
          opacity={1}
          tileSize={256}
          attribution="Traffic © TomTom"
          eventHandlers={{
            tileerror: ({ tile }) => {
              console.error(
                "TomTom traffic tile failed:",
                tile?.src
              );
            },
          }}
        />
      </Pane>
      <Pane name="trajectory" style={{ zIndex: 460 }} />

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

      <MapCameraFocus
        cameraPoints={cameraPoints}
        cameraSignature={cameraSignature}
        vehicles={vehicles}
        autoFollow={settings.autoFollowVehicle}
      />

    </MapContainer>
  );
}


export default MapView;