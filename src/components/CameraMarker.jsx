import { Marker, Popup, Tooltip } from "react-leaflet";
import L from "leaflet";
import { useAppSettings } from "@/hooks/useAppSettings";


/** Divicon keeps markers theme-consistent without extra image assets. */
const cameraIcon = (online) =>
  L.divIcon({
    className: "",
    html: `<span style="display:grid;place-items:center;width:26px;height:26px;border-radius:8px;
      background:${online ? "oklch(0.66 0.17 250 / 0.9)" : "oklch(0.45 0.02 258 / 0.9)"};
      border:1px solid oklch(0.9 0.02 250 / 0.5);box-shadow:0 0 12px oklch(0.66 0.17 250 / 0.6);
      color:#eaf2ff;font-size:12px;font-weight:700;">C</span>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });

export function CameraMarker({ camera, showLabel = false }) {
  const settings = useAppSettings();
  const online = camera.status !== "offline";
  return (
    <Marker position={[camera.lat, camera.lng]} icon={cameraIcon(online)}>
      {showLabel && <Tooltip permanent direction="top" offset={[0, -12]}>{camera.name}</Tooltip>}
      <Popup>
        <div className="space-y-0.5 text-xs">
          <p className="font-semibold">{camera.name}</p>
          {camera.location ? <p>{camera.location}</p> : null}
          <p>Status: {online ? "Online" : "Offline"}</p>
          {camera.last_detection_at ? (
            <p>Last detection: {new Date(camera.last_detection_at).toLocaleString(undefined, { hour12: settings.timeFormat === "12h" })}</p>
          ) : null}
        </div>
      </Popup>
    </Marker>
  );
}

export default CameraMarker;
