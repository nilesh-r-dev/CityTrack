import os
from pathlib import Path

import httpx
from dotenv import load_dotenv

TRACK4_DIR = Path(__file__).resolve().parent
load_dotenv(TRACK4_DIR / ".env", override=False)

TOMTOM_API_KEY = os.getenv("TOMTOM_API_KEY")

if not TOMTOM_API_KEY:
    raise RuntimeError("TOMTOM_API_KEY not found in .env")


TOMTOM_URL = (
    "https://api.tomtom.com/"
    "traffic/services/4/"
    "flowSegmentData/absolute/10/json"
)


async def get_traffic(latitude: float, longitude: float):
    params = {
        "key": TOMTOM_API_KEY,
        "point": f"{latitude},{longitude}",
        "unit": "KMPH",
    }

    async with httpx.AsyncClient(timeout=20) as client:
        response = await client.get(
            TOMTOM_URL,
            params=params
        )

    response.raise_for_status()

    data = response.json()

    flow = data.get("flowSegmentData", {})

    current_speed = flow.get("currentSpeed", 0)
    free_flow_speed = flow.get("freeFlowSpeed", 0)
    confidence = flow.get("confidence", 0)
    road_closure = flow.get("roadClosure", False)

    # Traffic intensity:
    # 0 = free flowing
    # 1 = very congested
    if free_flow_speed > 0:
        intensity = 1 - (
            current_speed / free_flow_speed
        )
    else:
        intensity = 0

    intensity = max(0, min(1, intensity))

    coordinates = flow.get(
        "coordinates",
        {}
    ).get("coordinate", [])

    return {
        "latitude": latitude,
        "longitude": longitude,
        "current_speed": current_speed,
        "free_flow_speed": free_flow_speed,
        "confidence": confidence,
        "road_closure": road_closure,
        "intensity": round(intensity, 3),
        "coordinates": coordinates,
    }