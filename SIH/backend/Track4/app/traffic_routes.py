import sys
from pathlib import Path

from fastapi import APIRouter, Query

sys.path.append(
    str(Path(__file__).resolve().parent.parent)
)

import tomtom_service

router = APIRouter(
    prefix="/api/traffic",
    tags=["Traffic"]
)


@router.get("/point")
async def traffic_point(
    latitude: float = Query(...),
    longitude: float = Query(...)
):
    data = await tomtom_service.get_traffic(
        latitude,
        longitude
    )

    return {
        "success": True,
        "traffic": data
    }