import { useEffect } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";

const DEFAULT_CENTER = [18.5204, 73.8567];

const isValidPosition = (position) =>
  position &&
  Number.isFinite(position.lat) &&
  position.lat >= -90 &&
  position.lat <= 90 &&
  Number.isFinite(position.lng) &&
  position.lng >= -180 &&
  position.lng <= 180;

function SyncPosition({ position }) {
  const map = useMap();
  useEffect(() => {
    if (isValidPosition(position)) {
      map.setView(
        [position.lat, position.lng],
        Math.max(map.getZoom(), 16),
        { animate: false },
      );
    }
  }, [map, position]);
  return null;
}

function LocationClickHandler({ onChange }) {
  useMapEvents({
    click(event) {
      onChange({
        lat: Number(event.latlng.lat.toFixed(6)),
        lng: Number(event.latlng.lng.toFixed(6)),
      });
    },
  });
  return null;
}

export default function CameraLocationPicker({ position, onChange }) {
  const hasPosition = isValidPosition(position);
  const center = hasPosition ? [position.lat, position.lng] : DEFAULT_CENTER;

  return (
    <div className="overflow-hidden rounded-md border border-border">
      <MapContainer
        center={center}
        zoom={hasPosition ? 16 : 13}
        scrollWheelZoom
        className="h-64 w-full"
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution="&copy; OpenStreetMap contributors"
        />
        <SyncPosition position={position} />
        <LocationClickHandler onChange={onChange} />
        {hasPosition ? (
          <CircleMarker
            center={[position.lat, position.lng]}
            radius={9}
            pathOptions={{ color: "#ffffff", weight: 3, fillColor: "#4c1d95", fillOpacity: 1 }}
          >
            <Popup>Camera location</Popup>
          </CircleMarker>
        ) : null}
      </MapContainer>
    </div>
  );
}
