
import os
import logging
import struct
import zlib
from pathlib import Path

import httpx
from dotenv import load_dotenv
from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

TRACK4_DIR = Path(__file__).resolve().parent.parent
load_dotenv(TRACK4_DIR / ".env", override=False)

TOMTOM_API_KEY = os.getenv("TOMTOM_API_KEY")
LOGGER = logging.getLogger(__name__)
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"

router = APIRouter(
    prefix="/api/traffic",
    tags=["Traffic Tiles"],
)


def _is_valid_png(content: bytes) -> bool:
    if not content.startswith(PNG_SIGNATURE):
        return False

    offset = len(PNG_SIGNATURE)
    found_ihdr = False
    found_idat = False
    found_iend = False

    while offset + 12 <= len(content):
        chunk_length = struct.unpack_from(">I", content, offset)[0]
        chunk_type_start = offset + 4
        chunk_data_start = offset + 8
        chunk_end = chunk_data_start + chunk_length
        crc_end = chunk_end + 4

        if crc_end > len(content):
            return False

        chunk_type = content[chunk_type_start:chunk_data_start]
        chunk_data = content[chunk_data_start:chunk_end]
        expected_crc = struct.unpack_from(">I", content, chunk_end)[0]

        if zlib.crc32(chunk_type + chunk_data) & 0xFFFFFFFF != expected_crc:
            return False

        if not found_ihdr:
            if chunk_type != b"IHDR" or chunk_length != 13:
                return False
            width, height = struct.unpack_from(">II", chunk_data)
            if width == 0 or height == 0:
                return False
            found_ihdr = True
        elif chunk_type == b"IHDR":
            return False

        if chunk_type == b"IDAT":
            found_idat = True
        elif chunk_type == b"IEND":
            if chunk_length != 0 or not found_idat:
                return False
            found_iend = True
            offset = crc_end
            break

        offset = crc_end

    return found_ihdr and found_idat and found_iend and offset == len(content)


@router.get("/tile/{z}/{x}/{y}")
async def get_traffic_tile(z: int, x: int, y: int):
    if not TOMTOM_API_KEY:
        raise HTTPException(
            status_code=500,
            detail="TOMTOM_API_KEY is missing from Track4 .env",
        )

    if not (0 <= z <= 22 and 0 <= x < 2**z and 0 <= y < 2**z):
        raise HTTPException(
            status_code=400,
            detail="Invalid tile coordinates",
        )

    url = (
        "https://api.tomtom.com/maps/orbis/traffic/"
        f"flow/raster/tile/{z}/{x}/{y}"
    )

    params = {
        "apiVersion": 2,
        "style": "light",
        "tileSize": 256,
    }

    headers = {
        "TomTom-Api-Key": TOMTOM_API_KEY,
        "TomTom-Api-Version": "2",
        "Accept": "image/png",
    }

    try:
        async with httpx.AsyncClient(timeout=20) as client:
            upstream = await client.get(
                url,
                params=params,
                headers=headers,
            )

        content_type = upstream.headers.get("content-type", "")

        if upstream.status_code != 200:
            LOGGER.warning(
                "TomTom traffic tile request failed with HTTP %s for %s/%s/%s",
                upstream.status_code,
                z,
                x,
                y,
            )
            raise HTTPException(
                status_code=502,
                detail=f"TomTom traffic tile request failed (HTTP {upstream.status_code})",
            )

        if content_type.partition(";")[0].strip().lower() != "image/png":
            LOGGER.warning(
                "TomTom traffic tile returned unexpected content type %r for %s/%s/%s",
                content_type,
                z,
                x,
                y,
            )
            raise HTTPException(
                status_code=502,
                detail="TomTom did not return a PNG traffic tile",
            )

        if not _is_valid_png(upstream.content):
            LOGGER.warning(
                "TomTom traffic tile returned invalid PNG data for %s/%s/%s",
                z,
                x,
                y,
            )
            raise HTTPException(
                status_code=502,
                detail="TomTom returned an invalid PNG traffic tile",
            )

        return Response(
            content=upstream.content,
            media_type="image/png",
            headers={"Cache-Control": "public, max-age=60"},
        )

    except httpx.TimeoutException as exc:
        LOGGER.warning(
            "TomTom traffic tile request timed out for %s/%s/%s",
            z,
            x,
            y,
        )
        raise HTTPException(
            status_code=504,
            detail="TomTom traffic tile request timed out",
        ) from exc
    except httpx.HTTPError as exc:
        LOGGER.warning(
            "TomTom traffic tile request failed for %s/%s/%s (%s)",
            z,
            x,
            y,
            type(exc).__name__,
        )
        raise HTTPException(
            status_code=502,
            detail="Unable to contact TomTom for the traffic tile",
        ) from exc
