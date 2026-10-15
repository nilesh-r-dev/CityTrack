import { Marker, Popup } from "react-leaflet";
import L from "leaflet";


const vehicleIcon = L.divIcon({
  className: "",
  html: `<span style="display:block;width:16px;height:16px;border-radius:50%;
    background:oklch(0.82 0.15 200);border:2px solid oklch(0.2 0.03 258);
    box-shadow:0 0 14px oklch(0.82 0.15 200 / 0.8);"></span>`,
  iconSize: [16, 16],
  iconAnchor: [8, 8],
});

export function VehicleMarker({ vehicle }) {
  if (vehicle.lat == null || vehicle.lng == null) return null;
  return (
    <Marker position={[vehicle.lat, vehicle.lng]} icon={vehicleIcon}>
      <Popup>
        <div className="space-y-0.5 text-xs">
          <p className="font-semibold">{vehicle.plate}</p>
          {vehicle.camera_name ? <p>Camera: {vehicle.camera_name}</p> : null}
          <p>Measured speed: {vehicle.speed_kmh == null ? "Not available" : `${vehicle.speed_kmh.toFixed(1)} km/h`}</p>
          <p>{new Date(vehicle.timestamp).toLocaleString()}</p>
        </div>
      </Popup>
    </Marker>
  );
}

export default VehicleMarker;
