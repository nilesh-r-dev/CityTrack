
import json
import os
from pathlib import Path

import psycopg2
from psycopg2.extras import execute_values

JSON_FILE = (
    Path(__file__).parent
    / "runs"
    / "final_anpr"
    / "final_results.json"
)

DB_CONFIG = {
    "host": "127.0.0.1",
    "port": 6281,
    "dbname": "anpr_db",
    "user": "anpr_user",
    "password": os.getenv("ANPR_DB_PASSWORD", ""),
}

def main():
    if not DB_CONFIG["password"]:
        raise SystemExit(
            "ANPR_DB_PASSWORD is missing. Set it in PowerShell first."
        )

    with JSON_FILE.open("r", encoding="utf-8") as f:
        events = json.load(f)

    if not isinstance(events, list):
        raise ValueError("Expected a JSON list of events.")

    required = ("event_id", "camera_id", "vehicle_id", "timestamp")
    for i, event in enumerate(events):
        missing = [key for key in required if not event.get(key)]
        if missing:
            raise ValueError(
                f"Event {i} is missing required fields: {missing}"
            )

    cameras = {}
    for event in events:
        camera_id = event["camera_id"]
        cameras.setdefault(camera_id, event)

    with psycopg2.connect(**DB_CONFIG) as conn:
        with conn.cursor() as cur:
            # Register missing cameras. Existing camera coordinates are preserved.
            for camera_id, event in cameras.items():
                cur.execute(
                    """
                    INSERT INTO cameras
                        (camera_id, camera_name, latitude, longitude, status)
                    VALUES (%s, %s, %s, %s, 'active')
                    ON CONFLICT (camera_id) DO NOTHING
                    """,
                    (
                        camera_id,
                        camera_id,
                        event.get("latitude"),
                        event.get("longitude"),
                    ),
                )

            rows = [
                (
                    e["event_id"],
                    e["camera_id"],
                    e["vehicle_id"],
                    e.get("plate_number"),
                    e["timestamp"],
                    e.get("latitude"),
                    e.get("longitude"),
                    e.get("confidence"),
                )
                for e in events
            ]

            execute_values(
                cur,
                """
                INSERT INTO vehicle_events
                    (event_id, camera_id, vehicle_id, plate_number,
                     timestamp, latitude, longitude, confidence)
                VALUES %s
                ON CONFLICT (event_id) DO NOTHING
                """,
                rows,
            )

    print(f"Source events: {len(events)}")
    print(f"Camera IDs: {', '.join(sorted(cameras))}")
    print("Import completed. Existing event IDs were not duplicated.")

if __name__ == "__main__":
    main()
