
import json
import os
from pathlib import Path

import psycopg2
from psycopg2.extras import execute_values

JSON_FILE = Path(
    r"E:\SIH_Full_Integrated_Project\SIH\backend\runs\final_anpr\final_results.json"
)

# These match the current Docker Compose configuration.
DB_CONFIG = {
    "host": "127.0.0.1",
    "port": 5432,
    "dbname": "anpr_db",
    "user": "anpr_user",
    "password": os.getenv("ANPR_DB_PASSWORD", ""),
}

def main():
    if not DB_CONFIG["password"]:
        raise SystemExit(
            "Set ANPR_DB_PASSWORD in PowerShell before running this script."
        )

    with JSON_FILE.open("r", encoding="utf-8") as file:
        events = json.load(file)

    if not isinstance(events, list):
        raise ValueError("Expected the JSON file to contain a list of events.")

    with psycopg2.connect(**DB_CONFIG) as conn:
        with conn.cursor() as cur:
            # Register each camera using the first available coordinates.
            cameras = {}
            for event in events:
                camera_id = event.get("camera_id")
                if not camera_id:
                    raise ValueError("An event is missing camera_id.")

                cameras.setdefault(camera_id, event)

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

            rows = []
            for event in events:
                rows.append((
                    event["event_id"],
                    event["camera_id"],
                    event["vehicle_id"],
                    event.get("plate_number"),
                    event["timestamp"],
                    event.get("latitude"),
                    event.get("longitude"),
                    event.get("confidence"),
                ))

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

    print(f"Processed {len(events)} source events.")
    print(f"Camera IDs: {', '.join(sorted(cameras))}")
    print("Existing event IDs were preserved without duplication.")

if __name__ == "__main__":
    main()
