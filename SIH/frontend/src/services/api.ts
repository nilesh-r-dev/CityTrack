// Centralized API layer
import axios from "axios";
import type {
  Alert,
  AnalyticsData,
  Camera,
  Trajectory,
  VehicleDetection,
} from "@/types";

export const API_BASE_URL =
  (import.meta.env["VITE_API_BASE_URL"] as string | undefined) ||
  (import.meta.env.PROD
    ? "https://citytrack-uphq.onrender.com"
    : "");

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
  headers: {
    "Content-Type": "application/json",
  },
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
  cameraMetadata?: Record<string, { lat?: number; lng?: number }>;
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
  {
    id: "CAM_01",
    name: "Camera 1",
    location: "Downtown Square",
    lat: 18.5204,
    lng: 73.8567,
    status: "online",
  },
  {
    id: "CAM_02",
    name: "Camera 2",
    location: "Market Road",
    lat: 18.525,
    lng: 73.8601,
    status: "online",
  },
  {
    id: "CAM_03",
    name: "Camera 3",
    location: "Civic Center",
    lat: 18.527,
    lng: 73.862,
    status: "online",
  },
  {
    id: "CAM_04",
    name: "Camera 4",
    location: "River Front",
    lat: 18.53,
    lng: 73.865,
    status: "offline",
  },
  {
    id: "CAM_05",
    name: "Camera 5",
    location: "Airport Link",
    lat: 18.531,
    lng: 73.865,
    status: "online",
  },
];

const USER_CAMERAS_STORAGE_KEY = "sih.user-cameras.v1";

const getUserCameras = (): Camera[] => {
  if (typeof window === "undefined") return [];

  const stored = window.localStorage.getItem(
    USER_CAMERAS_STORAGE_KEY
  );

  if (!stored) return [];

  const cameras: unknown = JSON.parse(stored);

  if (
    !Array.isArray(cameras) ||
    !cameras.every(
      (camera) =>
        camera !== null &&
        typeof camera === "object" &&
        typeof camera.id === "string" &&
        typeof camera.name === "string" &&
        typeof camera.lat === "number" &&
        typeof camera.lng === "number" &&
        Number.isFinite(camera.lat) &&
        Number.isFinite(camera.lng) &&
        camera.lat >= -90 &&
        camera.lat <= 90 &&
        camera.lng >= -180 &&
        camera.lng <= 180
    )
  ) {
    throw new Error(
      "Saved camera list is invalid. Remove the saved camera data and add your cameras again."
    );
  }

  return cameras;
};

const saveUserCameras = (cameras: Camera[]) => {
  if (typeof window === "undefined") {
    throw new Error(
      "Cameras can only be managed in a browser."
    );
  }

  window.localStorage.setItem(
    USER_CAMERAS_STORAGE_KEY,
    JSON.stringify(cameras)
  );
};

const normalizePlate = (
  plate: string | undefined | null
) => String(plate ?? "").trim().toUpperCase();

const fallbackVehicleByPlate = (
  plate: string
): VehicleDetection | null => {
  const normalized = normalizePlate(plate);

  const match = DEMO_EVENTS.find(
    (event) =>
      normalizePlate(event.plate_number) === normalized
  );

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

const fallbackTrajectoryByPlate = (
  plate: string
): Trajectory => {
  const normalized = normalizePlate(plate);

  const points = DEMO_EVENTS.filter(
    (event) =>
      normalizePlate(event.plate_number) === normalized
  )
    .sort(
      (a, b) =>
        new Date(a.timestamp).getTime() -
        new Date(b.timestamp).getTime()
    )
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
  Array.from(
    new Map(
      DEMO_EVENTS.map((event) => [
        event.plate_number,
        fallbackVehicleByPlate(event.plate_number),
      ])
    ).values()
  ).filter(
    (vehicle): vehicle is VehicleDetection =>
      vehicle !== null
  );

const fallbackDashboard = () => ({
  vehiclesToday: DEMO_EVENTS.length,
  activeCameras: DEMO_CAMERAS.filter(
    (camera) => camera.status === "online"
  ).length,
  alerts: 2,
  avgSpeed: 46,
});

// Corrected AnalyticsData properties
const fallbackAnalytics = (): AnalyticsData => ({
  hourly_trend: [
    { label: "00:00", value: 6 },
    { label: "04:00", value: 10 },
    { label: "08:00", value: 30 },
    { label: "12:00", value: 42 },
    { label: "16:00", value: 36 },
    { label: "20:00", value: 18 },
  ],
  camera_counts: [
    { label: "CAM_01", value: 40 },
    { label: "CAM_02", value: 26 },
    { label: "CAM_03", value: 22 },
    { label: "CAM_04", value: 12 },
  ],
  traffic_density: [],
  origin_destination: [],
  heatmap: [],
  congestion_bottlenecks: [],
  average_speed_kmh: 46,
});

const ENABLE_DEMO_FALLBACK =
  (import.meta.env["VITE_ENABLE_DEMO_FALLBACK"] ??
    "true") === "true";

const isEmptyPayload = <T>(value: T): boolean => {
  if (value == null) return true;

  if (typeof value === "string") {
    return value.trim().length === 0;
  }

  if (Array.isArray(value)) {
    return value.length === 0;
  }

  if (typeof value === "object") {
    return Object.keys(
      value as Record<string, unknown>
    ).length === 0;
  }

  return false;
};

const withFallback = <T>(
  request: () => Promise<T>,
  fallback: T,
  fallbackOnEmpty = false
): Promise<T> => {
  return request()
    .then((value) => {
      if (
        ENABLE_DEMO_FALLBACK &&
        fallbackOnEmpty &&
        isEmptyPayload(value)
      ) {
        return fallback;
      }

      return value;
    })
    .catch((error) => {
      if (!ENABLE_DEMO_FALLBACK) {
        throw error;
      }

      return fallback;
    });
};

export const api = {
  // Dashboard
  getDashboard: async () =>
    withFallback(
      () =>
        http
          .get("/api/dashboard")
          .then((res) => res.data),
      fallbackDashboard()
    ),

  // Live vehicles
  getLiveVehicles: async (): Promise<
    VehicleDetection[]
  > =>
    withFallback(
      () =>
        http
          .get("/api/vehicles/live")
          .then((res) => res.data),
      fallbackVehicleList()
    ),

  // Detected vehicles
  getDetectedVehicles: async (): Promise<
    VehicleDetection[]
  > =>
    withFallback<VehicleDetection[]>(
      async () => {
        let data: unknown;

        try {
          ({ data } = await http.get(
            "/api/videos/results"
          ));
        } catch (error) {
          if (
            !axios.isAxiosError(error) ||
            error.response?.status !== 404
          ) {
            throw error;
          }

          ({ data } = await http.get("/events"));
        }

        const events = Array.isArray(data)
          ? data
          : data &&
              typeof data === "object" &&
              "events" in data
            ? data.events
            : undefined;

        if (!Array.isArray(events)) {
          throw new Error(
            "The backend returned an invalid detected-vehicles response."
          );
        }

        return events
          .filter(
            (event) =>
              event && typeof event === "object"
          )
          .map((event, index) => {
            const plate =
              normalizePlate(
                event.plate ?? event.plate_number
              ) || "Plate unavailable";

            const timestamp = event.timestamp ?? "";

            const speed = Number(
              event.speed_kmh ?? event.speed
            );

            const latitude =
              event.lat ?? event.latitude;

            const longitude =
              event.lng ?? event.longitude;

            return {
              id: String(
                event.id ??
                  event.event_id ??
                  `${plate || "unknown"}-${timestamp}-${index}`
              ),
              plate,
              camera_id: event.camera_id,
              camera_name:
                event.camera_name ?? event.camera_id,
              area: event.area,
              video_name:
                event.video_name ?? event.video,
              vehicle_type: event.vehicle_type,
              confidence: event.confidence,
              timestamp,
              status: event.status ?? "Detected",

              ...(latitude != null &&
              Number.isFinite(Number(latitude))
                ? { lat: Number(latitude) }
                : {}),

              ...(longitude != null &&
              Number.isFinite(Number(longitude))
                ? { lng: Number(longitude) }
                : {}),

              speed_kmh: Number.isFinite(speed)
                ? speed
                : null,
            };
          });
      },

      DEMO_EVENTS.map((event, index) => ({
        id: `${event.plate_number}-${event.timestamp}-${index}`,
        plate: event.plate_number,
        camera_id: event.camera_id,
        camera_name: event.camera_id,
        timestamp: event.timestamp,
        status: "Detected",
        lat: event.latitude,
        lng: event.longitude,
      }))
    ),

  // Vehicle details
  getVehicle: async (
    plate: string
  ): Promise<VehicleDetection> =>
    withFallback(
      () =>
        http
          .get(
            `/api/vehicle/${encodeURIComponent(plate)}`
          )
          .then((res) => res.data),

      fallbackVehicleByPlate(plate) ?? {
        id: "demo",
        plate: normalizePlate(plate),
        camera_name: "CAM_01",
        timestamp: new Date().toISOString(),
        status: "Detected",
      },

      true
    ),

  // Vehicle trajectory
  getTrajectory: async (
    plate: string
  ): Promise<Trajectory> =>
    withFallback(
      () =>
        http
          .get(
            `/api/trajectory/${encodeURIComponent(plate)}`
          )
          .then((res) => res.data),

      fallbackTrajectoryByPlate(plate),
      true
    ),

  // Alerts
  getAlerts: async (): Promise<Alert[]> =>
    http.get("/api/alerts").then((res) => res.data),

  // Camera list
  getCameras: async (): Promise<Camera[]> => {
    const cameras = await withFallback<Camera[]>(
      () =>
        http
          .get("/api/cameras")
          .then((res) => res.data),

      DEMO_CAMERAS
    );

    const userCameras = getUserCameras();

    const camerasById = new Map<string, Camera>();

    for (const camera of [...cameras, ...userCameras]) {
      const lat = Number(
        camera.lat ??
          (camera as Camera & { latitude?: number })
            .latitude
      );

      const lng = Number(
        camera.lng ??
          (camera as Camera & { longitude?: number })
            .longitude
      );

      if (
        !camera.id ||
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180
      ) {
        continue;
      }

      if (!camerasById.has(camera.id)) {
        camerasById.set(camera.id, {
          ...camera,
          lat,
          lng,
        });
      }
    }

    return [...camerasById.values()];
  },

  // Add user camera
  addUserCamera: (
    camera: Omit<Camera, "id" | "status">
  ): Camera => {
    const cameras = getUserCameras();

    const usedIds = new Set(
      cameras.map((savedCamera) => savedCamera.id)
    );

    let id = `USER_CAM_${Date.now()}`;
    let suffix = 1;

    while (usedIds.has(id)) {
      id = `USER_CAM_${Date.now()}_${suffix}`;
      suffix += 1;
    }

    const newCamera: Camera = {
      ...camera,
      id,
      status: "online",
    };

    saveUserCameras([...cameras, newCamera]);

    return newCamera;
  },

  // Corrected camera update function
  updateUserCamera: (
    id: string,
    updates: Omit<Camera, "id" | "status">
  ): Camera => {
    if (!id.startsWith("USER_CAM_")) {
      throw new Error(
        "Only manually added cameras can be edited here."
      );
    }

    const cameras = getUserCameras();

    const index = cameras.findIndex(
      (camera) => camera.id === id
    );

    const existingCamera = cameras[index];

    if (index < 0 || !existingCamera) {
      throw new Error(
        "This camera was not found in this browser."
      );
    }

    const updatedCamera: Camera = {
      ...existingCamera,
      ...updates,
      id: existingCamera.id,
      status: existingCamera.status,
    };

    cameras[index] = updatedCamera;

    saveUserCameras(cameras);

    return updatedCamera;
  },

  // Delete user camera
  deleteUserCamera: (id: string) => {
    if (!id.startsWith("USER_CAM_")) {
      throw new Error(
        "Only manually added cameras can be removed here."
      );
    }

    saveUserCameras(
      getUserCameras().filter(
        (camera) => camera.id !== id
      )
    );
  },

  // Traffic analytics
  getAnalytics: async (): Promise<AnalyticsData> =>
    withFallback(
      () =>
        http
          .get("/api/traffic/analytics")
          .then((res) => res.data),

      fallbackAnalytics()
    ),

  // Blacklist management
  getBlacklist: async () =>
    http
      .get("/api/blacklist")
      .then((res) => res.data),

  createBlacklistVehicle: async (
    payload: BlacklistVehiclePayload
  ) =>
    http
      .post("/api/blacklist", payload)
      .then((res) => res.data),

  updateBlacklistVehicle: async (
    id: string | number,
    payload: Partial<BlacklistVehiclePayload>
  ) =>
    http
      .put(
        `/api/blacklist/${encodeURIComponent(String(id))}`,
        payload
      )
      .then((res) => res.data),

  deleteBlacklistVehicle: async (
    id: string | number
  ) =>
    http
      .delete(
        `/api/blacklist/${encodeURIComponent(String(id))}`
      )
      .then((res) => res.data),

  // Search vehicle
  searchVehicle: async (plate: string) =>
    withFallback(
      () =>
        http
          .get(
            `/api/vehicle/search?plate=${encodeURIComponent(plate)}`
          )
          .then((res) => res.data),

      fallbackVehicleByPlate(plate),
      true
    ),

  // Upload videos
  uploadVideos: async (
    payload: VideoUploadPayload
  ) => {
    if (payload.files && payload.files.length > 0) {
      const formData = new FormData();

      payload.files.forEach((file) =>
        formData.append("files", file, file.name)
      );

      const { data } = await http.post(
        "/api/videos/upload",
        formData,
        {
          headers: {
            "Content-Type": "multipart/form-data",
          },
        }
      );

      return data;
    }

    const { data } = await http.post(
      "/api/videos/upload",
      payload
    );

    return data;
  },

  // Process videos using ANPR
  processVideos: async (payload: VideoUploadPayload) => {
    if (!payload.files?.length) {
      throw new Error("Please select at least one video file.");
    }
    const formData = new FormData();
    payload.files.forEach((file) => formData.append("files", file, file.name));
    (payload.cameraIds ?? []).forEach((id) => formData.append("camera_ids", id));
    formData.append("camera_metadata", JSON.stringify(payload.cameraMetadata ?? {}));

    let jobId: string;
    try {
      const { data } = await http.post("/api/videos/process?background=true", formData, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 120000,
      });
      if (!data.job_id) {
        // An older backend may have returned its synchronous result.
        if (typeof data.ok === "boolean" && Array.isArray(data.results)) return data;
        throw new Error("The backend did not return a processing job ID. Deploy the backend update first.");
      }
      jobId = String(data.job_id);
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const detail = error.response?.data?.detail;
        if (typeof detail === "string") throw new Error(detail);
        throw new Error("Video upload or job submission failed. Check the Render backend.");
      }
      throw error;
    }

    const deadline = Date.now() + 17 * 60 * 1000;
    let failures = 0;
    while (Date.now() < deadline) {
      await new Promise<void>((resolve) => setTimeout(resolve, 5000));
      let job;
      try {
        const { data } = await http.get("/api/videos/jobs/" + encodeURIComponent(jobId), {
          timeout: 20000,
          params: { _t: Date.now() },
        });
        job = data;
        failures = 0;
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 404) {
          throw new Error("The backend lost the processing job, possibly after restarting. Check Render logs.");
        }
        failures += 1;
        if (failures >= 3) {
          throw new Error("The backend stopped responding during processing. Check Render logs and memory.");
        }
        continue;
      }
      if (job.status === "failed") {
        throw new Error(job.result?.message || "Video processing failed. Check Render logs.");
      }
      if (job.status === "completed") {
        if (job.result?.ok !== true) throw new Error("Processing finished without a valid result.");
        return job.result;
      }
    }
    throw new Error("Video processing exceeded 17 minutes. Check Render logs before trying again.");
  },

  // Video processing status
  getVideoStatus: async () =>
    withFallback(
      () =>
        http
          .get("/api/videos/status")
          .then((res) => res.data),

      [
        {
          status: "idle",
          queue: 0,
          current: null,
        },
      ]
    ),

  // Video processing results
  getVideoResults: async () =>
    withFallback(
      () =>
        http
          .get("/api/videos/results")
          .then((res) => res.data),

      {
        detections: [
          {
            plate: "MH12AB1234",
            camera: "CAM_01",
          },
          {
            plate: "MH14CD5678",
            camera: "CAM_03",
          },
        ],
      }
    ),

  // Backend integration health check
  healthCheck: async () =>
    withFallback(
      () =>
        http
          .get("/api/integration/status")
          .then((res) => res.data),

      {
        track4: {
          connected: false,
          source: "demo-fallback",
          count: 0,
        },
        track5: {
          connected: false,
          source: "demo-fallback",
          count: 0,
        },
        model: {
          name: "demo",
          path: "demo",
          loaded: false,
          source: "demo-fallback",
        },
        overall: "fallback-demo",
      }
    ),
};

// Convert API errors into readable messages
export function toErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    console.error("API Error:", error);

    if (error.response) {
      return `Backend error ${error.response.status}: ${
        JSON.stringify(error.response.data)
      }`;
    }

    return `${error.code ?? "Network error"}: ${error.message}`;
  }

  return error instanceof Error
    ? error.message
    : "Unknown error";
}

