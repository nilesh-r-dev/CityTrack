from __future__ import annotations

import math
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any

DUPLICATE_WINDOW = timedelta(seconds=5)


def _confidence_score(event: dict[str, Any]) -> float:
    try:
        score = float(event.get("confidence") or 0)
    except (TypeError, ValueError):
        return 0.0
    return score if math.isfinite(score) else 0.0


def deduplicate_detection_events(
    events: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    grouped_events: dict[
        tuple[str, str, str],
        list[tuple[datetime, dict[str, Any]]],
    ] = defaultdict(list)
    ungrouped_events = []

    for event in events:
        try:
            timestamp = datetime.fromisoformat(
                str(event["timestamp"]).replace("Z", "+00:00")
            )
        except (KeyError, TypeError, ValueError):
            ungrouped_events.append(event)
            continue

        if timestamp.tzinfo is None:
            timestamp = timestamp.replace(tzinfo=timezone.utc)

        plate = str(event.get("plate_number", "")).strip().upper()
        camera_id = event.get("camera_id")
        video_id = event.get("video_id") or event.get("video_name")
        if not plate or not camera_id or not video_id:
            ungrouped_events.append(event)
            continue

        key = (
            plate,
            str(camera_id),
            str(video_id),
        )
        grouped_events[key].append((timestamp, event))

    deduplicated_events = ungrouped_events
    for detections in grouped_events.values():
        detections.sort(key=lambda item: item[0])
        cluster_start = None
        best_event = None
        best_confidence = float("-inf")

        for timestamp, event in detections:
            if cluster_start is None or timestamp - cluster_start > DUPLICATE_WINDOW:
                if best_event is not None:
                    deduplicated_events.append(best_event)
                cluster_start = timestamp
                best_event = event
                best_confidence = _confidence_score(event)
                continue

            confidence = _confidence_score(event)
            if confidence >= best_confidence:
                best_event = event
                best_confidence = confidence

        if best_event is not None:
            deduplicated_events.append(best_event)

    return sorted(
        deduplicated_events,
        key=lambda event: str(event.get("timestamp") or ""),
    )
