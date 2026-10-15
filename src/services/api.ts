// Centralized API layer. Point VITE_API_BASE_URL at the FastAPI backend.
import axios from "axios";
import type { Alert, AnalyticsData, Camera, Trajectory, VehicleDetection } from "@/types";

export const API_BASE_URL =
  (import.meta.env["VITE_API_BASE_URL"] as string | undefined) ??
  (typeof window === "undefined" ? "http://localhost:8204" : `${window.location.protocol}//${window.location.hostname}:8204`);

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 8000,
  headers: { "Content-Type": "application/json" },
});

type BlacklistVehiclePayload = {
  vehicle_number: string;
  owner_name?: string;
  vehicle_type?: string;
  reason?: string;
  severity?: "critical" | "warning" | "normal";
  priority?: string;
  notes?: string;
};

type VideoUploadPayload = {
  videos?: string[];
  files?: File[];
  cameraIds?: string[];
  [key: string]: unknown;
};

const DEMO_EVENTS = [
  {
    vehicle_id: "track_127",
    plate_number: "MH12AB1234",
    camera_id: "CAM_01",
    latitude: 18.5204,
    longitude: 73.8567,
    timestamp: "2026-09-09T10:00:00Z",
  },
  {
    vehicle_id: "track_127",
    plate_number: "MH12AB1234",
    camera_id: "CAM_02",
    latitude: 18.525,
    longitude: 73.8601,
    timestamp: "2026-09-09T10:02:00Z",
  },
  {
    vehicle_id: "track_127",
    plate_number: "MH12AB1234",
    camera_id: "CAM_05",
    latitude: 18.531,
    longitude: 73.865,
    timestamp: "2026-09-09T10:05:00Z",
  },
  {
    vehicle_id: "track_204",
    plate_number: "MH14CD5678",
    camera_id: "CAM_01",
    latitude: 18.5205,
    longitude: 73.8568,
    timestamp: "2026-09-09T10:01:00Z",
  },
  {
    vehicle_id: "track_204",
    plate_number: "MH14CD5678",
    camera_id: "CAM_03",
    latitude: 18.527,
    longitude: 73.862,
    timestamp: "2026-09-09T10:04:00Z",
  },
];

const DEMO_CAMERAS: Camera[] = [
  { id: "CAM_01", name: "Camera 1", location: "Downtown Square", lat: 18.5204, lng: 73.8567, status: "online" },
  { id: "CAM_02", name: "Camera 2", location: "Market Road", lat: 18.525, lng: 73.8601, status: "online" },
  { id: "CAM_03", name: "Camera 3", location: "Civic Center", lat: 18.527, lng: 73.862, status: "online" },
  { id: "CAM_04", name: "Camera 4", location: "River Front", lat: 18.53, lng: 73.865, status: "offline" },
  { id: "CAM_05", name: "Camera 5", location: "Airport Link", lat: 18.531, lng: 73.865, status: "online" },
];

const normalizePlate = (plate: string | undefined | null) => String(plate ?? "").trim().toUpperCase();

const fallbackVehicleByPlate = (plate: string): VehicleDetection | null => {
  const normalized = normalizePlate(plate);
  const match = DEMO_EVENTS.find((event) => normalizePlate(event.plate_number) === normalized);
  if (!match) return null;

  return {
    id: match.vehicle_id,
    plate: match.plate_number,
    camera_id: match.camera_id,
    camera_name: match.camera_id,
    timestamp: match.timestamp,
    lat: match.latitude,
    lng: match.longitude,
    status: "Detected",
  };
};

const fallbackTrajectoryByPlate = (plate: string): Trajectory => {
  const normalized = normalizePlate(plate);
  const points = DEMO_EVENTS.filter((event) => normalizePlate(event.plate_number) === normalized)
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    .map((event) => ({
      lat: event.latitude,
      lng: event.longitude,
      timestamp: event.timestamp,
      camera_name: event.camera_id,
    }));

  return {
    plate: normalized,
    points,
  };
};

const fallbackVehicleList = (): VehicleDetection[] =>
  Array.from(new Map(DEMO_EVENTS.map((event) => [event.plate_number, fallbackVehicleByPlate(event.plate_number)])).values()).filter(Boolean) as VehicleDetection[];

const fallbackDashboard = () => ({
  vehiclesToday: DEMO_EVENTS.length,
  activeCameras: DEMO_CAMERAS.filter((camera) => camera.status === "online").length,
  alerts: 2,
  avgSpeed: 46,
});

const fallbackAnalytics = (): AnalyticsData => ({
  hourlyTraffic: [
    { label: "00:00", value: 6 },
    { label: "04:00", value: 10 },
    { label: "08:00", value: 30 },
    { label: "12:00", value: 42 },
    { label: "16:00", value: 36 },
    { label: "20:00", value: 18 },
  ],
  vehicleTypes: [
    { label: "Car", value: 58 },
    { label: "Truck", value: 24 },
    { label: "Bike", value: 18 },
  ],
  cameraStats: [
    { label: "CAM_01", value: 40 },
    { label: "CAM_02", value: 26 },
    { label: "CAM_03", value: 22 },
    { label: "CAM_04", value: 12 },
  ],
});

const ENABLE_DEMO_FALLBACK = (import.meta.env["VITE_ENABLE_DEMO_FALLBACK"] as string | undefined) === "true";

const withFallback = <T>(request: () => Promise<T>, fallback: T) => {
  if (!ENABLE_DEMO_FALLBACK) {
    return request();
  }
  return request().catch(() => fallback);
};

/** Live data is the default; demo fallback is explicitly opt-in. */
export const api = {
  getDashboard: async () => withFallback(() => http.get("/api/dashboard").then((res) => res.data), fallbackDashboard()),
  getLiveVehicles: async (): Promise<VehicleDetection[]> =>
    withFallback(() => http.get("/api/vehicles/live").then((res) => res.data), fallbackVehicleList()),
  getVehicle: async (plate: string): Promise<VehicleDetection> =>
    withFallback(
      () => http.get(`/api/vehicle/${encodeURIComponent(plate)}`).then((res) => res.data),
      fallbackVehicleByPlate(plate) ?? {
        id: "demo",
        plate: normalizePlate(plate),
        camera_name: "CAM_01",
        timestamp: new Date().toISOString(),
        status: "Detected",
      },
    ),
  getTrajectory: async (plate: string): Promise<Trajectory> =>
    withFallback(
      () => http.get(`/api/trajectory/${encodeURIComponent(plate)}`).then((res) => res.data),
      fallbackTrajectoryByPlate(plate),
    ),
  getAlerts: async (): Promise<Alert[]> =>
    withFallback(() => http.get("/api/alerts").then((res) => res.data), []),
  getCameras: async (): Promise<Camera[]> =>
    withFallback(() => http.get("/api/cameras").then((res) => res.data), DEMO_CAMERAS),
  getAnalytics: async (): Promise<AnalyticsData> =>
    withFallback(() => http.get("/api/traffic/analytics").then((res) => res.data), fallbackAnalytics()),

  getBlacklist: async () => withFallback(() => http.get("/api/blacklist").then((res) => res.data), []),
  createBlacklistVehicle: async (payload: BlacklistVehiclePayload) =>
    withFallback(() => http.post("/api/blacklist", payload).then((res) => res.data), payload),
  updateBlacklistVehicle: async (id: string | number, payload: Partial<BlacklistVehiclePayload>) =>
    withFallback(() => http.put(`/api/blacklist/${encodeURIComponent(String(id))}`, payload).then((res) => res.data), { id, ...payload }),
  deleteBlacklistVehicle: async (id: string | number) =>
    withFallback(() => http.delete(`/api/blacklist/${encodeURIComponent(String(id))}`).then((res) => res.data), { deleted: true, id }),
  searchVehicle: async (plate: string) =>
    withFallback(
      () => http.get(`/api/vehicle/search?plate=${encodeURIComponent(plate)}`).then((res) => res.data),
      fallbackVehicleByPlate(plate),
    ),

  uploadVideos: async (payload: VideoUploadPayload) =>
    withFallback(async () => {
      if (payload.files && payload.files.length > 0) {
        const formData = new FormData();
        payload.files.forEach((file) => formData.append("files", file, file.name));
        const { data } = await http.post("/api/videos/upload", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        return data;
      }

      const { data } = await http.post("/api/videos/upload", payload);
      return data;
    }, {
      ok: true,
      uploaded: payload.files?.length ?? 0,
      files: (payload.files ?? []).map((file) => ({ name: file.name, stored_as: file.name, path: file.name })),
      message: "Demo mode: upload accepted locally without a live backend.",
    }),
  processVideos: async (payload: VideoUploadPayload) =>
    withFallback(async () => {
      if (payload.files && payload.files.length > 0) {
        const formData = new FormData();
        payload.files.forEach((file) => formData.append("files", file, file.name));
        (payload.cameraIds ?? []).forEach((cameraId) => formData.append("camera_ids", cameraId));
        const { data } = await http.post("/api/videos/process", formData, {
          headers: { "Content-Type": "multipart/form-data" },
          timeout: 0,
        });
        return data;
      }

      const { data } = await http.post("/api/videos/process", payload);
      return data;
    }, {
      ok: true,
      processed: payload.files?.length ?? 0,
      results: (payload.files ?? []).map((file) => ({
        video: file.name,
        detections: [],
        warning: "Demo mode: processed without a live backend.",
      })),
      detected_plates: [],
      message: "Demo mode: processing completed without a live backend.",
    }),
  getVideoStatus: async () =>
    withFallback(() => http.get("/api/videos/status").then((res) => res.data), [
      {
        status: "idle",
        queue: 0,
        current: null,
      },
    ]),
  getVideoResults: async () =>
    withFallback(() => http.get("/api/videos/results").then((res) => res.data), {
      detections: [
        { plate: "MH12AB1234", camera: "CAM_01" },
        { plate: "MH14CD5678", camera: "CAM_03" },
      ],
    }),
  healthCheck: async () =>
    withFallback(
      () => http.get("/api/integration/status").then((res) => res.data),
      {
        track4: { connected: false, source: "demo-fallback", count: 0 },
        track5: { connected: false, source: "demo-fallback", count: 0 },
        model: { name: "demo", path: "demo", loaded: false, source: "demo-fallback" },
        overall: "fallback-demo",
      },
    ),
};

/** Normalizes any thrown error into a short, readable message. */
export function toErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.response) return `Backend responded with ${error.response.status}`;
    return "Backend unreachable";
  }
  return error instanceof Error ? error.message : "Unknown error";
}
