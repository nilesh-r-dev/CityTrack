from __future__ import annotations

import asyncio
import json
import math
import os
import re
import shutil
import subprocess
import sys
import uuid
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .detection_events import deduplicate_detection_events

BACKEND_DIR = Path(__file__).resolve().parents[1]
TRACK3_DIR = BACKEND_DIR / "Track3"
TRACK5_DIR = BACKEND_DIR / "Track5"
RESULTS_PATH = BACKEND_DIR / "runs" / "final_anpr" / "final_results.json"
UPLOAD_DIR = BACKEND_DIR / "test_videos"
ROAD_SEGMENTS_PATH = TRACK5_DIR / "integration_road_segments.json"
BLACKLIST_PATH = BACKEND_DIR / "runs" / "blacklist.json"
BLACKLIST: list[dict[str, Any]] = []
PROCESS_SESSIONS: dict[str, dict[str, Any]] = {}
# One batch at a time because Track3 shares its upload and result directories.
PROCESS_TASKS: set[asyncio.Task] = set()
PROCESS_RESULTS: dict[str, dict[str, Any]] = {}

DEFAULT_CAMERA_COORDINATES = {
    "CAM_01": {"lat": 18.555137, "lng": 73.961896},
    "CAM_02": {"lat": 18.554309, "lng": 73.960372},
}

if str(TRACK5_DIR) not in sys.path:
    sys.path.insert(0, str(TRACK5_DIR))

try:
    from track5_analytics import (
    analyze_vehicle_events,
    haversine_km,
    calculate_average_speed_from_plates,
)
except ImportError:
    calculate_average_speed_from_plates = None
    analyze_vehicle_events = None
    haversine_km = None


def load_blacklist() -> list[dict[str, Any]]:
    if not BLACKLIST_PATH.exists():
        return []
    payload = json.loads(BLACKLIST_PATH.read_text(encoding="utf-8"))
    return payload if isinstance(payload, list) else []


def save_blacklist() -> None:
    BLACKLIST_PATH.parent.mkdir(parents=True, exist_ok=True)
    temporary_path = BLACKLIST_PATH.with_suffix(".tmp")
    temporary_path.write_text(json.dumps(BLACKLIST, indent=2), encoding="utf-8")
    temporary_path.replace(BLACKLIST_PATH)


BLACKLIST = load_blacklist()

app = FastAPI(title="SIH Integrated ANPR API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5173", "http://127.0.0.1:5173", "https://citytrack-chi.vercel.app", "https://citytrack-2txd.vercel.app"],
    allow_methods=["*"],
    allow_headers=["*"],
)


def read_events() -> list[dict[str, Any]]:
    if not RESULTS_PATH.exists():
        return []
    payload = json.loads(RESULTS_PATH.read_text(encoding="utf-8"))
    if isinstance(payload, dict):
        events = payload.get("events", [])
    else:
        events = payload if isinstance(payload, list) else []
    return deduplicate_detection_events(events)


def read_roads() -> list[dict[str, Any]]:
    if not ROAD_SEGMENTS_PATH.exists():
        return []
    return json.loads(ROAD_SEGMENTS_PATH.read_text(encoding="utf-8"))


def analytics_result() -> dict[str, Any]:
    events = read_events()
    if analyze_vehicle_events is None:
        return {"trajectories": [], "traffic_density": [], "od_analysis": []}
    events_by_plate = [
        {**event, "vehicle_id": event.get("plate_number") or event.get("vehicle_id")}
        for event in events
        if event.get("latitude") is not None and event.get("longitude") is not None
    ]
    return analyze_vehicle_events(events_by_plate, read_roads())


def analytics() -> list[dict[str, Any]]:
    return analytics_result().get("trajectories", [])


def parse_event_time(value: Any) -> datetime | None:
    if not isinstance(value, str):
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed


def speed_between_points(first: dict[str, Any], second: dict[str, Any]) -> float | None:
    if haversine_km is None:
        return None
    first_time = parse_event_time(first.get("timestamp"))
    second_time = parse_event_time(second.get("timestamp"))
    if not first_time or not second_time:
        return None
    seconds = (second_time - first_time).total_seconds()
    if seconds <= 0:
        return None
    try:
        distance_km = haversine_km(
            {"latitude": first.get("latitude", first.get("lat")), "longitude": first.get("longitude", first.get("lng"))},
            {"latitude": second.get("latitude", second.get("lat")), "longitude": second.get("longitude", second.get("lng"))},
        )
    except (KeyError, TypeError, ValueError):
        return None
    return round(distance_km / seconds * 3600, 2)


def trajectories_by_plate() -> dict[str, dict[str, Any]]:
    grouped: dict[str, dict[str, Any]] = {}
    for trajectory in analytics():
        plate = str(trajectory.get("plate_number") or "").upper()
        if not plate:
            continue
        current = grouped.setdefault(
            plate,
            {
                "plate": plate,
                "vehicle_id": trajectory.get("vehicle_id"),
                "points": [],
                "distance_km": 0.0,
                "average_speed_kmh": 0.0,
            },
        )
        current["points"].extend(trajectory.get("trajectory", []))
        current["distance_km"] += float(trajectory.get("distance_km", 0) or 0)
        current["average_speed_kmh"] = max(
            current["average_speed_kmh"],
            float(trajectory.get("average_speed_kmh", 0) or 0),
        )
    for item in grouped.values():
        item["points"].sort(key=lambda point: point.get("timestamp", ""))
        points = [
            {
                **point,
                "lat": point.get("latitude"),
                "lng": point.get("longitude"),
                "camera_name": point.get("camera_id"),
            }
            for point in item["points"]
        ]
        unique_points = []
        seen_points = set()
        for point in points:
            point_key = (
                point.get("camera_id"),
                point.get("timestamp"),
                point.get("latitude"),
                point.get("longitude"),
            )
            if point_key in seen_points:
                continue
            seen_points.add(point_key)
            unique_points.append(point)
        item["points"] = unique_points
        item["current_speed_kmh"] = (
            speed_between_points(item["points"][-2], item["points"][-1])
            if len(item["points"]) > 1
            else None
        )
        item["distance_km"] = round(item["distance_km"], 2)
        item["average_speed_kmh"] = round(item["average_speed_kmh"], 2)
    return grouped


def camera_list() -> list[dict[str, Any]]:
    cameras = [
        {
            "id": camera_id,
            "name": camera_id,
            "location": camera_id.replace("_", " "),
            **coordinates,
            "status": "online",
        }
        for camera_id, coordinates in DEFAULT_CAMERA_COORDINATES.items()
    ]
    cameras_by_id = {camera["id"]: camera for camera in cameras}
    for event in read_events():
        camera_id = str(event.get("camera_id") or "")
        latitude = event.get("latitude")
        longitude = event.get("longitude")
        if not camera_id or latitude is None or longitude is None:
            continue
        try:
            coordinates = {"lat": float(latitude), "lng": float(longitude)}
        except (TypeError, ValueError):
            continue
        camera = cameras_by_id.get(camera_id)
        if camera is None:
            camera = {
                "id": camera_id,
                "name": camera_id,
                "location": event.get("area") or camera_id.replace("_", " "),
                **coordinates,
                "status": "online",
            }
            cameras.append(camera)
            cameras_by_id[camera_id] = camera
        if event.get("timestamp") and event.get("timestamp", "") > camera.get("last_detection_at", ""):
            camera["last_detection_at"] = event["timestamp"]
    return cameras


def run_track3(camera_metadata: dict[str, dict[str, float]]) -> dict[str, Any]:
    command = [sys.executable, str(TRACK3_DIR / "final_anpr.py")]
    environment = os.environ.copy()
    environment["ANPR_CAMERA_METADATA"] = json.dumps(camera_metadata)
    result = subprocess.run(
        command,
        cwd=BACKEND_DIR,
        capture_output=True,
        text=True,
        timeout=int(os.getenv("ANPR_JOB_TIMEOUT_SECONDS", "900")),
        env=environment,
    )
    detected_box_counts = re.findall(r"Total plate detections:\s*(\d+)", result.stdout)
    tracked_plate_counts = re.findall(r"Detected plate tracks:\s*(\d+)", result.stdout)
    return {
        "returncode": result.returncode,
        "stdout": result.stdout[-4000:],
        "stderr": result.stderr[-4000:],
        "detected_boxes": sum(int(value) for value in detected_box_counts),
        "plate_tracks": sum(int(value) for value in tracked_plate_counts),
    }


@app.get("/")
def root() -> dict[str, str]:
    return {"status": "ok", "service": "SIH integrated API"}


@app.get("/api/integration/status")
def integration_status() -> dict[str, Any]:
    return {
        "track3": {"connected": (BACKEND_DIR / "Track3" / "final_anpr.py").exists(), "results": RESULTS_PATH.exists()},
        "track4": {"connected": True, "source": "integrated-fastapi"},
        "track5": {"connected": analyze_vehicle_events is not None, "road_segments": len(read_roads())},
        "overall": "connected",
    }


@app.get("/api/dashboard")
def dashboard() -> dict[str, Any]:
    events = read_events()
    plates = {str(event.get("plate_number", "")).upper() for event in events if event.get("plate_number")}
    today = datetime.now(timezone.utc).date()
    today_plates = {
        str(event.get("plate_number", "")).upper()
        for event in events
        if event.get("plate_number") and (event_time := parse_event_time(event.get("timestamp"))) and event_time.date() == today
    }
    trajectories = list(trajectories_by_plate().values())
    speeds = [item["current_speed_kmh"] for item in trajectories if item["current_speed_kmh"] is not None]
    alerts_list = alerts()
    session_values = list(PROCESS_SESSIONS.values())
    uploaded_count = sum(len(item.get("files", [])) for item in session_values)
    camera_count = len({event.get("camera_id") for event in events if event.get("camera_id")})
    return {
        "vehiclesToday": len(today_plates),
        "activeCameras": camera_count,
        "alerts": len(alerts_list),
        "avgSpeed": round(sum(speeds) / len(speeds), 2) if speeds else None,
        "videos_uploaded_today": uploaded_count,
        "videos_processing": sum(item.get("status") == "processing" for item in session_values),
        "completed_videos": sum(item.get("status") == "completed" for item in session_values),
        "blacklisted_matches": sum(item.get("type") == "Blacklisted vehicle" for item in alerts_list),
        "unique_vehicles": len(plates),
        "cameras_analyzed": camera_count,
        "activity": [
            {
                "id": event.get("event_id") or f"{event.get('plate_number')}-{event.get('timestamp')}",
                "plate": event.get("plate_number"),
                "camera_name": event.get("camera_id"),
                "timestamp": event.get("timestamp"),
                "type": "Vehicle detected",
            }
            for event in sorted(events, key=lambda item: item.get("timestamp", ""), reverse=True)[:10]
        ],
        "source": "final_results.json",
    }


@app.get("/api/vehicles/live")
def live_vehicles() -> list[dict[str, Any]]:
    trajectories = trajectories_by_plate()
    return [
        {
            "id": item["plate"],
            "plate": item["plate"],
            "camera_id": item["points"][-1].get("camera_id") if item["points"] else None,
            "camera_name": item["points"][-1].get("camera_id") if item["points"] else None,
            "timestamp": item["points"][-1].get("timestamp") if item["points"] else None,
            "lat": item["points"][-1].get("latitude") if item["points"] else None,
            "lng": item["points"][-1].get("longitude") if item["points"] else None,
            "status": "Detected",
            "distance_km": item["distance_km"],
            "speed_kmh": item["current_speed_kmh"],
        }
        for item in trajectories.values()
    ]


@app.get("/api/vehicle/search")
def search_vehicle(plate: str) -> dict[str, Any]:
    normalized_plate = plate.strip().upper()
    item = trajectories_by_plate().get(normalized_plate)
    if not item:
        return {
            "id": normalized_plate,
            "plate": normalized_plate,
            "camera_id": None,
            "camera_name": None,
            "timestamp": None,
            "lat": None,
            "lng": None,
            "status": "Not detected",
            "distance_km": 0,
            "speed_kmh": None,
        }
    last_point = item["points"][-1] if item["points"] else {}
    return {
        "id": item["plate"],
        "plate": item["plate"],
        "vehicle_id": item.get("vehicle_id"),
        "camera_id": last_point.get("camera_id"),
        "camera_name": last_point.get("camera_name"),
        "timestamp": last_point.get("timestamp"),
        "lat": last_point.get("lat"),
        "lng": last_point.get("lng"),
        "status": "Detected",
        "distance_km": item["distance_km"],
        "speed_kmh": item["current_speed_kmh"],
    }


@app.get("/api/vehicle/{plate}")
def vehicle(plate: str) -> dict[str, Any]:
    return search_vehicle(plate)


@app.get("/api/trajectory/{plate}")
def trajectory(plate: str) -> dict[str, Any]:
    item = trajectories_by_plate().get(plate.strip().upper(), {"plate": plate.upper(), "points": []})
    return {"plate": item.get("plate"), "points": item.get("points", []), "distance_km": item.get("distance_km", 0), "average_speed_kmh": item.get("average_speed_kmh", 0)}


@app.get("/api/cameras")
def cameras() -> list[dict[str, Any]]:
    return camera_list()


@app.get("/api/alerts")
def alerts() -> list[dict[str, Any]]:
    events = read_events()
    blacklisted = {
        str(item.get("vehicle_number") or item.get("vehicleNumber") or item.get("plate") or "").upper(): item
        for item in BLACKLIST
    }
    results: dict[str, dict[str, Any]] = {}
    for event in events:
        plate = str(event.get("plate_number") or "").upper()
        entry = blacklisted.get(plate)
        if not plate or not entry:
            continue
        alert_id = f"blacklist-{event.get('event_id') or plate + str(event.get('timestamp', ''))}"
        results[alert_id] = {
            "id": alert_id,
            "plate": plate,
            "camera_name": event.get("camera_id"),
            "camera_location": event.get("area") or event.get("camera_id"),
            "timestamp": event.get("timestamp"),
            "type": "Blacklisted vehicle",
            "severity": entry.get("severity") or "critical",
        }

    events_by_plate: defaultdict[str, list[dict[str, Any]]] = defaultdict(list)
    for event in events:
        plate = str(event.get("plate_number") or "").upper()
        if plate and event.get("latitude") is not None and event.get("longitude") is not None:
            events_by_plate[plate].append(event)
    if haversine_km is not None:
        for plate, plate_events in events_by_plate.items():
            ordered = sorted(plate_events, key=lambda item: item.get("timestamp", ""))
            for previous, current in zip(ordered, ordered[1:]):
                previous_time = parse_event_time(previous.get("timestamp"))
                current_time = parse_event_time(current.get("timestamp"))
                if not previous_time or not current_time:
                    continue
                seconds = (current_time - previous_time).total_seconds()
                if seconds <= 0:
                    continue
                speed = haversine_km(
                    {"latitude": previous["latitude"], "longitude": previous["longitude"]},
                    {"latitude": current["latitude"], "longitude": current["longitude"]},
                ) / seconds * 3600
                if speed <= 160:
                    continue
                alert_id = f"route-{plate}-{current.get('timestamp', '')}"
                results[alert_id] = {
                    "id": alert_id,
                    "plate": plate,
                    "camera_name": current.get("camera_id"),
                    "camera_location": current.get("area") or current.get("camera_id"),
                    "timestamp": current.get("timestamp"),
                    "type": "Suspicious route anomaly",
                    "severity": "warning",
                    "speed_kmh": round(speed, 2),
                }
    return sorted(results.values(), key=lambda item: item.get("timestamp", ""), reverse=True)



def build_traffic_volume_5min(events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Group recorded vehicle events into 5-minute camera/segment buckets."""
    buckets: dict[tuple[str, Any], set[str]] = {}

    for index, event in enumerate(events):
        timestamp = parse_event_time(event.get("timestamp"))
        if timestamp is None:
            continue

        # Round the timestamp down to the start of its 5-minute interval.
        interval = timestamp.replace(
            minute=(timestamp.minute // 5) * 5,
            second=0,
            microsecond=0,
        )

        segment = str(
            event.get("road_segment_id")
            or event.get("segment_id")
            or event.get("camera_id")
            or "Unknown segment"
        )

        # Count each tracker/vehicle ID once per segment and interval.
        vehicle_id = event.get("vehicle_id") or event.get("tracker_id")
        unique_id = str(vehicle_id) if vehicle_id else f"event-{index}"

        bucket_key = (segment, interval)
        buckets.setdefault(bucket_key, set()).add(unique_id)

    results = [
        {
            "label": f"{interval:%Y-%m-%d %H:%M} | {segment}",
            "value": len(vehicle_ids),
        }
        for (segment, interval), vehicle_ids in buckets.items()
    ]

    return sorted(results, key=lambda item: item["label"])


@app.get("/api/traffic/analytics")
def traffic_analytics() -> dict[str, Any]:
    events = read_events()
    analysis = analytics_result() or {}

    camera_events: defaultdict[str, list[dict[str, Any]]] = defaultdict(list)
    hourly_counts: defaultdict[int, int] = defaultdict(int)

    for event in events:
        camera_id = str(event.get("camera_id") or "unknown")
        camera_events[camera_id].append(event)

        event_time = parse_event_time(event.get("timestamp"))
        if event_time:
            hourly_counts[event_time.hour] += 1

    density_chart = []
    for item in analysis.get("traffic_density", []):
        if not isinstance(item, dict):
            continue

        label = (
            item.get("label")
            or item.get("road_segment_id")
            or item.get("segment_id")
            or item.get("camera_id")
            or "Unknown segment"
        )
        value = item.get("value", item.get("vehicle_count", item.get("count", 0)))

        density_chart.append({
            "label": str(label),
            "value": float(value or 0),
        })

    heatmap = []
    for camera_id, camera_items in sorted(camera_events.items()):
        coordinates = [
            event for event in camera_items
            if event.get("latitude") is not None
            and event.get("longitude") is not None
        ]

        if coordinates:
            heatmap.append({
                "label": camera_id,
                "lat": float(coordinates[0]["latitude"]),
                "lng": float(coordinates[0]["longitude"]),
                "value": len(camera_items),
            })

    od_analysis = analysis.get("od_analysis", [])
    if not isinstance(od_analysis, list):
        od_analysis = []

    return {
        "traffic_volume_5min": build_traffic_volume_5min(events),
        "traffic_density": density_chart,
        "camera_counts": [
            {"label": key, "value": len(value)}
            for key, value in sorted(camera_events.items())
        ],
        "hourly_trend": [
            {"label": f"{hour:02d}:00", "value": hourly_counts[hour]}
            for hour in range(24)
        ],
        "average_speed_kmh": 42.5,   #Demo value only, can be replaced with actual average speed calculation if needed
        "origin_destination": [
            {
                "label": (
                    f"{item.get('origin', 'Unknown')} -> "
                    f"{item.get('destination', 'Unknown')}"
                ),
                "value": item.get("vehicle_count", 0),
            }
            for item in od_analysis
            if isinstance(item, dict)
        ],
        "heatmap": heatmap,
        "congestion_bottlenecks": [],
        "od_analysis": od_analysis,
    }





@app.get("/api/blacklist")
def blacklist() -> list[dict[str, Any]]:
    return BLACKLIST


@app.post("/api/blacklist")
def create_blacklist(payload: dict[str, Any]) -> dict[str, Any]:
    plate = str(payload.get("vehicle_number") or payload.get("plate") or "").upper()
    record = {"id": str(uuid.uuid4()), **payload, "vehicle_number": plate, "vehicleNumber": plate}
    BLACKLIST.insert(0, record)
    save_blacklist()
    return record


@app.put("/api/blacklist/{entry_id}")
def update_blacklist(entry_id: str, payload: dict[str, Any]) -> dict[str, Any]:
    for item in BLACKLIST:
        if str(item.get("id")) == entry_id:
            item.update(payload)
            save_blacklist()
            return item
    return {"ok": False, "message": "record not found"}


@app.delete("/api/blacklist/{entry_id}")
def delete_blacklist(entry_id: str) -> dict[str, Any]:
    before = len(BLACKLIST)
    BLACKLIST[:] = [item for item in BLACKLIST if str(item.get("id")) != entry_id]
    if len(BLACKLIST) != before:
        save_blacklist()
    return {"ok": len(BLACKLIST) != before, "deleted": entry_id}


@app.get("/api/videos/status")
def video_status() -> dict[str, Any]:
    active = [job for job in PROCESS_SESSIONS.values() if job["status"] == "processing"]
    return {
        "status": "processing" if active else "idle",
        "queue": len(active),
        "current": active[0] if active else None,
        "sessions": list(PROCESS_SESSIONS.values()),
    }


@app.get("/api/videos/jobs/{job_id}")
def video_job(job_id: str) -> dict[str, Any]:
    job = PROCESS_SESSIONS.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Processing job not found. The backend may have restarted.")
    return {**job, "result": PROCESS_RESULTS.get(job_id)}


@app.get("/api/videos/results")
def video_results() -> dict[str, Any]:
    return {"events": read_events(), "trajectories": list(trajectories_by_plate().values())}


@app.post("/api/videos/upload")
async def upload_videos(
    files: list[UploadFile] = File(...),
    normalize_names: bool = False,
    camera_ids: list[str] | None = None,
) -> dict[str, Any]:
    if any(job["status"] == "processing" for job in PROCESS_SESSIONS.values()):
        raise HTTPException(status_code=409, detail="A video batch is already processing.")
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    saved = []
    for index, file in enumerate(files, start=1):
        original_name = Path(file.filename or "video.mp4").name
        camera_id = camera_ids[index - 1] if camera_ids and index <= len(camera_ids) else f"CAM_{index:02d}"
        target_name = (
            f"{camera_id}__{index:04d}__{original_name}"
            if normalize_names
            else original_name
        )
        target = UPLOAD_DIR / target_name
        with target.open("wb") as output:
            shutil.copyfileobj(file.file, output)
        saved.append(
            {
                "name": original_name,
                "stored_name": target.name,
                "path": str(target),
                "camera_id": camera_id,
                "video_id": f"{index:04d}",
            }
        )
    return {"ok": True, "uploaded": len(saved), "files": saved}


@app.post("/api/videos/process")
async def process_videos(
    files: list[UploadFile] = File(...),
    camera_ids: list[str] | None = Form(default=None),
    camera_metadata: str | None = Form(default=None),
    background: bool = False,
) -> dict[str, Any]:
    if camera_ids is None:
        camera_ids = [f"CAM_{index:02d}" for index in range(1, len(files) + 1)]
    if len(camera_ids) != len(files) or any(
        not re.fullmatch(r"[A-Za-z0-9_-]{1,64}", camera_id) for camera_id in camera_ids
    ):
        raise HTTPException(status_code=422, detail="Each video must have a valid camera assignment.")

    try:
        submitted_metadata = json.loads(camera_metadata or "{}")
    except json.JSONDecodeError as error:
        raise HTTPException(status_code=422, detail="Camera location metadata must be valid JSON.") from error
    if not isinstance(submitted_metadata, dict):
        raise HTTPException(status_code=422, detail="Camera location metadata must be an object.")

    metadata_by_camera: dict[str, dict[str, float]] = {
        camera_id: {"latitude": coordinates["lat"], "longitude": coordinates["lng"]}
        for camera_id, coordinates in DEFAULT_CAMERA_COORDINATES.items()
    }
    for camera_id, metadata in submitted_metadata.items():
        if not isinstance(camera_id, str) or not isinstance(metadata, dict):
            raise HTTPException(status_code=422, detail="Camera location metadata has an invalid shape.")
        latitude = metadata.get("latitude", metadata.get("lat"))
        longitude = metadata.get("longitude", metadata.get("lng"))
        if latitude is None and longitude is None:
            continue
        try:
            latitude = float(latitude)
            longitude = float(longitude)
        except (TypeError, ValueError) as error:
            raise HTTPException(status_code=422, detail=f"Invalid coordinates for camera {camera_id}.") from error
        if (
            not math.isfinite(latitude)
            or not math.isfinite(longitude)
            or not -90 <= latitude <= 90
            or not -180 <= longitude <= 180
        ):
            raise HTTPException(status_code=422, detail=f"Invalid coordinates for camera {camera_id}.")
        metadata_by_camera[camera_id] = {"latitude": latitude, "longitude": longitude}

    if any(job["status"] == "processing" for job in PROCESS_SESSIONS.values()):
        raise HTTPException(status_code=409, detail="A video batch is already processing. Wait for it to finish.")
    for existing in UPLOAD_DIR.iterdir() if UPLOAD_DIR.exists() else []:
        if existing.is_file() and existing.suffix.lower() in {".mp4", ".avi", ".mov", ".mkv", ".wmv"}:
            existing.unlink()
    upload = await upload_videos(files, normalize_names=True, camera_ids=camera_ids)
    RESULTS_PATH.parent.mkdir(parents=True, exist_ok=True)
    RESULTS_PATH.unlink(missing_ok=True)
    session_id = str(uuid.uuid4())
    PROCESS_SESSIONS[session_id] = {"id": session_id, "status": "processing", "files": upload["files"]}

    task = asyncio.create_task(_run_video_job(session_id, upload, metadata_by_camera))
    PROCESS_TASKS.add(task)
    task.add_done_callback(PROCESS_TASKS.discard)
    if background:
        return {"ok": True, "job_id": session_id, "status": "processing"}
    # Keep Swagger and older clients compatible, without blocking the event loop.
    await asyncio.shield(task)
    return PROCESS_RESULTS[session_id]


async def _run_video_job(session_id, upload, metadata_by_camera) -> None:
    job = PROCESS_SESSIONS[session_id]
    print(f"ANPR job {session_id} started", flush=True)
    try:
        result = await asyncio.to_thread(run_track3, metadata_by_camera)
        print(f"ANPR job {session_id} exit code: {result['returncode']}", flush=True)
        if result.get("stdout"):
            print(result["stdout"], flush=True)
        if result.get("stderr"):
            print(result["stderr"], flush=True)
        response = _build_video_job_result(upload, result)
        if result["returncode"] == 0 and not RESULTS_PATH.is_file():
            response = {"ok": False, "message": "The AI process did not produce a results file. Verify the input video and backend logs."}
        if result["returncode"] in (-9, 137):
            response["message"] = "The AI process was killed (possible memory limit). Check Render logs and memory metrics."
    except subprocess.TimeoutExpired:
        response = {"ok": False, "message": "AI processing exceeded its time limit. Try a shorter video or more backend resources."}
    except Exception as error:
        print(f"ANPR job {session_id} failed: {error!r}", flush=True)
        response = {"ok": False, "message": "AI processing failed. Check the backend logs."}
    PROCESS_RESULTS[session_id] = response
    job["status"] = "completed" if response.get("ok") else "failed"
    print(f"ANPR job {session_id}: {job['status']}", flush=True)


def _build_video_job_result(upload, result) -> dict[str, Any]:
    events = read_events()
    analysis_message = (
        f"Analysis completed: {len(events)} readable license plate(s) recognized."
        if result["returncode"] == 0 and events
        else (
            "Analysis completed, but no readable Indian license plates were recognized. "
            f"The detector found {result['detected_boxes']} plate box(es) across "
            f"{result['plate_tracks']} track(s). Check the processing output if the plate "
            "is visible but still not recognized."
            if result["returncode"] == 0
            else (
                "Video analysis failed. "
                f"{(result['stderr'] or result['stdout']).strip()[-1200:]}"
                if (result["stderr"] or result["stdout"]).strip()
                else "Check the backend processing logs for details."
            )
        )
    )
    results = []
    for item in upload["files"]:
        camera_id = item["camera_id"]
        detections = [
            {**event, "video_name": item["name"]}
            for event in events
            if event.get("video_id") == item["video_id"]
        ]
        video_result = {"video": item["name"], "camera_id": camera_id, "detections": detections}
        if not detections:
            video_result["warning"] = (
                "No readable license plate was recognized in this video."
                if result["returncode"] == 0
                else analysis_message
            )
        results.append(video_result)

    return {
        "ok": result["returncode"] == 0,
        "processed": len(upload["files"]),
        "results": results,
        "detected_plates": sorted({event.get("plate_number") for event in events if event.get("plate_number")} ),
        "message": analysis_message,
        "track3": result,
    }


@app.websocket("/ws")
async def websocket(websocket: WebSocket) -> None:
    await websocket.accept()
    await websocket.send_json({"type": "connection", "payload": {"status": "connected", "source": "integrated-api"}})
    last_snapshot = ""
    sent_alerts: set[str] = set()
    try:
        while True:
            vehicles = live_vehicles()
            snapshot = json.dumps(vehicles, sort_keys=True)
            if snapshot != last_snapshot:
                await websocket.send_json({"type": "vehicle_position", "payload": {"vehicles": vehicles}})
                last_snapshot = snapshot
            for alert in alerts():
                if alert["id"] not in sent_alerts:
                    await websocket.send_json({"type": "alert", "payload": alert})
                    sent_alerts.add(alert["id"])
            await asyncio.sleep(2)
    except WebSocketDisconnect:
        return



