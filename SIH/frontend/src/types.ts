// Shared domain types. These mirror the expected FastAPI response shapes.

export type LatLng = [number, number];

export interface Camera {
  id: string;
  name: string;
  location?: string;
  lat: number;
  lng: number;
  status?: "online" | "offline";
  last_detection_at?: string | null;
}

export interface VehicleDetection {
  id?: string;
  plate: string;
  camera_id?: string;
  camera_name?: string;
  area?: string;
  video_name?: string;
  vehicle_type?: string;
  confidence?: number;
  timestamp: string;
  timestamp_seconds?: number;
  status?: string;
  lat?: number;
  lng?: number;
  speed_kmh?: number | null;
}

export interface Alert {
  id: string;
  plate: string;
  camera_name?: string;
  camera_location?: string;
  timestamp: string;
  type?: string;
  severity?: "critical" | "warning" | "normal";
}

export interface Trajectory {
  plate: string;
  points: Array<{ lat: number; lng: number; timestamp?: string; camera_name?: string }>;
}

export interface AnalyticsData {
  traffic_density?: Array<{ label: string; value: number }>;
  camera_counts?: Array<{ label: string; value: number }>;
  hourly_trend?: Array<{ label: string; value: number }>;
  origin_destination?: Array<{ label: string; value: number }>;
  heatmap?: Array<{ label: string; lat: number; lng: number; value: number }>;
  congestion_bottlenecks?: Array<{
    road_segment_id: string;
    label: string;
    vehicle_count: number;
    average_speed_kmh: number;
  }>;
  average_speed_kmh?: number;
}
