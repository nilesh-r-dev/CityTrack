import { useEffect, useState } from "react";

export const SETTINGS_STORAGE_KEY = "anpr.settings.v1";
export const SETTINGS_CHANGE_EVENT = "city-track-settings-change";

export const DEFAULT_APP_SETTINGS = {
  refreshSeconds: 15,
  timeFormat: "24h",
  density: "compact",
  soundAlerts: true,
  minSeverity: "warning",
  autoFollowVehicle: true,
  showTrajectory: true,
  showOfflineCameras: true,
  mapLabels: true,
  retentionDays: 30,
  maskPlates: false,
  auditLog: true,
  theme: "control-room",
};

export function readAppSettings() {
  if (typeof window === "undefined") return DEFAULT_APP_SETTINGS;
  try {
    const stored = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    return stored ? { ...DEFAULT_APP_SETTINGS, ...JSON.parse(stored) } : DEFAULT_APP_SETTINGS;
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function announceSettingsChange() {
  window.dispatchEvent(new Event(SETTINGS_CHANGE_EVENT));
}

export function useAppSettings() {
  const [settings, setSettings] = useState(DEFAULT_APP_SETTINGS);

  useEffect(() => {
    const sync = () => setSettings(readAppSettings());
    sync();
    window.addEventListener(SETTINGS_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SETTINGS_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return settings;
}
