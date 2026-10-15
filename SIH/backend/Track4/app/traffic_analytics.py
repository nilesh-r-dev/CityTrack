
from fastapi import APIRouter, HTTPException
from datetime import datetime, timezone
import sys
from pathlib import Path
import psycopg2

sys.path.append(str(Path(__file__).resolve().parent.parent))
import tomtom_service

router = APIRouter(
    prefix="/api/traffic",
    tags=["Traffic Analytics"]
)


def get_db_connection():
    return psycopg2.connect(
        host="localhost",
        port=5432,
        database="anpr_db",
        user="anpr_user",
        password="anpr_password"
    )


@router.get("/analytics")
async def traffic_analytics():
    # Existing TomTom traffic data
    latitude = 18.5204
    longitude = 73.8567

    try:
        traffic = await tomtom_service.get_traffic(latitude, longitude)
    except Exception:
        traffic = {}

    current_speed = traffic.get("current_speed", 0)
    intensity = traffic.get("intensity", 0)
    coordinates = traffic.get("coordinates", [])

    heatmap = []
    for point in coordinates:
        lat = point.get("latitude")
        lng = point.get("longitude")

        if lat is not None and lng is not None:
            heatmap.append({
                "latitude": float(lat),
                "longitude": float(lng),
                "intensity": float(intensity)
            })

    # ANPR data from PostgreSQL
    try:
        conn = get_db_connection()
        cur = conn.cursor()

        cur.execute("""
            SELECT camera_id, COUNT(*)
            FROM vehicle_events
            GROUP BY camera_id
            ORDER BY camera_id
        """)
        camera_counts = [
            {"camera_id": row[0], "vehicle_count": row[1]}
            for row in cur.fetchall()
        ]

        cur.execute("""
            SELECT
                date_trunc('hour', timestamp) AS hour,
                COUNT(*) AS vehicle_count
            FROM vehicle_events
            GROUP BY date_trunc('hour', timestamp)
            ORDER BY hour
        """)
        hourly_trend = [
            {
                "hour": row[0].isoformat(),
                "vehicle_count": row[1]
            }
            for row in cur.fetchall()
        ]

        cur.execute("""
            SELECT COUNT(*)
            FROM vehicle_events
        """)
        total_events = cur.fetchone()[0]

        cur.close()
        conn.close()

    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Could not read ANPR analytics from PostgreSQL: {exc}"
        )

    return {
        "total_events": total_events,
        "average_speed_kmh": current_speed,
        "traffic_density": [
            {
                "label": "Pune Traffic",
                "value": round(float(intensity) * 100, 2)
            }
        ],
        "camera_counts": camera_counts,
        "hourly_trend": hourly_trend,
        "origin_destination": [],
        "congestion_bottlenecks": [],
        "heatmap": heatmap
    }
