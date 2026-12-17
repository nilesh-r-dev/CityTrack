import os
import re
import json
import sys
import tempfile
import cv2
import numpy as np
from collections import defaultdict, Counter
from datetime import datetime, timedelta, timezone

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app.detection_events import deduplicate_detection_events

# CityTrack low-memory ONNX inference
ANPR_ENGINE = os.getenv(
    "ANPR_ENGINE",
    "onnx" if os.getenv("RENDER", "").lower() in {"true", "1"} else "torch",
).strip().lower()
if ANPR_ENGINE not in {"onnx", "torch"}:
    raise ValueError("ANPR_ENGINE must be onnx or torch")
USE_CLOUD_ONNX = ANPR_ENGINE == "onnx"

if USE_CLOUD_ONNX:
    from cloud_detector import CloudPlateDetector, LazyOCR, release_memory
    torch = None
    cv2.setNumThreads(1)
else:
    from ultralytics import YOLO
    from rapidocr_onnxruntime import RapidOCR
    try:
        import torch
    except ImportError:
        torch = None


# ============================================================
# CONFIGURATION
# ============================================================

MODEL_PATH = os.path.join(BACKEND_DIR, "best.onnx" if USE_CLOUD_ONNX else "best.pt")

VIDEO_DIR = r"test_videos"

OUTPUT_DIR = os.path.join("runs", "final_anpr")

VIDEO_EXTENSIONS = (
    ".mp4",
    ".avi",
    ".mov",
    ".mkv",
    ".wmv"
)

OUTPUT_DIR = os.path.join("runs", "final_anpr")

JSON_PATH = os.path.join(
    OUTPUT_DIR,
    "final_results.json"
)

# Kafka configuration
KAFKA_SERVER = os.getenv("KAFKA_SERVER", "localhost:9092")
KAFKA_TOPIC = "vehicle-events"

CONF_THRESHOLD = 0.20
IMG_SIZE = int(os.getenv("ANPR_IMG_SIZE", "512"))
FRAME_STRIDE = max(1, int(os.getenv("ANPR_FRAME_STRIDE", "1")))
DEVICE = os.getenv(
    "ANPR_DEVICE",
    "cuda:0" if torch is not None and torch.cuda.is_available() else "cpu",
)

# Padding around detected plate
PAD_X = 0.18
PAD_Y = 0.30

# Number of best crops used for OCR per track
BEST_CROPS = max(1, int(os.getenv("ANPR_BEST_CROPS", "4")))

# Minimum OCR confidence accepted
MIN_OCR_CONF = 0.30

DEFAULT_CAMERA_METADATA = {
    "CAM_01": {
        "latitude": 18.555137,
        "longitude": 73.961896
    },
    "CAM_02": {
        "latitude": 18.554309,
        "longitude": 73.960372
    }
}

camera_metadata_override = os.getenv("ANPR_CAMERA_METADATA")
CAMERA_METADATA = (
    json.loads(camera_metadata_override)
    if camera_metadata_override is not None
    else DEFAULT_CAMERA_METADATA
)


# ============================================================
# INDIAN STATE / UT CODES
# ============================================================

STATE_CODES = {
    "AN",
    "AP",
    "AR",
    "AS",
    "BR",
    "CH",
    "CG",
    "DD",
    "DL",
    "DN",
    "GA",
    "GJ",
    "HR",
    "HP",
    "JH",
    "JK",
    "KA",
    "KL",
    "LA",
    "LD",
    "MH",
    "ML",
    "MN",
    "MP",
    "MZ",
    "NL",
    "OD",
    "PB",
    "PY",
    "RJ",
    "SK",
    "TN",
    "TR",
    "TS",
    "UK",
    "UP",
    "WB"
}


# ============================================================
# FIND ALL VIDEOS
# ============================================================

def find_videos():

    if not os.path.isdir(VIDEO_DIR):

        print()
        print(
            "ERROR: Video directory not found:"
        )

        print(
            VIDEO_DIR
        )

        return []

    videos = []

    for filename in os.listdir(VIDEO_DIR):

        file_path = os.path.join(
            VIDEO_DIR,
            filename
        )

        if not os.path.isfile(file_path):
            continue

        extension = os.path.splitext(
            filename
        )[1].lower()

        if extension in VIDEO_EXTENSIONS:

            videos.append(
                file_path
            )

    videos.sort(
        key=lambda path:
            os.path.basename(path).lower()
    )

    return videos


def camera_id_from_video(video_path, index):
    match = re.match(
        r"^([A-Za-z0-9_-]+)__\d{4}__",
        os.path.basename(video_path)
    )
    return match.group(1) if match else f"CAM_{index:02d}"


def source_video_name(video_path):
    basename = os.path.basename(video_path)
    match = re.match(
        r"^[A-Za-z0-9_-]+__\d{4}__(.+)$",
        basename
    )
    return match.group(1) if match else basename


def source_video_id(video_path):
    match = re.match(
        r"^[A-Za-z0-9_-]+__(\d{4})__",
        os.path.basename(video_path)
    )
    return match.group(1) if match else os.path.basename(video_path)


# ============================================================
# CLEAN OCR TEXT
# ============================================================

def clean_text(text):

    text = str(text).upper()

    return re.sub(
        r"[^A-Z0-9]",
        "",
        text
    )


# ============================================================
# VALIDATE INDIAN PLATE FORMAT
#
# LL DD LL DDDD
#
# Example:
# MH12TH0838
# ============================================================

def valid_plate(text):

    text = clean_text(text)

    if len(text) == 10 and text[:2].isdigit() and text[2:4] == "BH":
        return text[4:8].isdigit() and text[8:10].isalpha()

    if len(text) == 9:
        return (
            text[:2] in STATE_CODES
            and text[2:4].isdigit()
            and text[4:5].isalpha()
            and text[5:9].isdigit()
        )

    return (
        len(text) == 10
        and text[:2] in STATE_CODES
        and text[2:4].isdigit()
        and text[4:6].isalpha()
        and text[6:10].isdigit()
    )


def normalize_plate_candidate(text):

    text = clean_text(text)

    if len(text) not in (9, 10):
        return None

    letter_corrections = {
        "0": "O",
        "1": "I",
        "2": "Z",
        "5": "S",
        "6": "G",
        "8": "B"
    }
    digit_corrections = {
        "O": "0",
        "Q": "0",
        "D": "0",
        "I": "1",
        "L": "1",
        "Z": "2",
        "S": "5",
        "G": "6",
        "B": "8"
    }

    patterns = [
        (set(range(2)) | set(range(4, 6)), set(range(2, 4)) | set(range(6, 10)))
    ]
    if len(text) == 9:
        patterns.append((set(range(2)) | {4}, set(range(2, 4)) | set(range(5, 9))))
        patterns.append(({2, 3, 8}, {0, 1, 4, 5, 6, 7}))

    for letter_positions, digit_positions in patterns:
        corrected = "".join(
            letter_corrections.get(character, character)
            if index in letter_positions
            else digit_corrections.get(character, character)
            if index in digit_positions
            else character
            for index, character in enumerate(text)
        )
        if valid_plate(corrected):
            return corrected

    if len(text) == 10:
        bharat_plate = "".join(
            digit_corrections.get(character, character)
            if index in {0, 1, 4, 5, 6, 7}
            else letter_corrections.get(character, character)
            if index in {2, 3, 8, 9}
            else character
            for index, character in enumerate(text)
        )
        if valid_plate(bharat_plate):
            return bharat_plate

    return None


# ============================================================
# CROP DETECTED PLATE WITH PADDING
# ============================================================

def crop_with_padding(frame, box):

    h, w = frame.shape[:2]

    x1, y1, x2, y2 = box

    box_width = x2 - x1
    box_height = y2 - y1

    x1 = int(
        max(
            0,
            x1 - box_width * PAD_X
        )
    )

    y1 = int(
        max(
            0,
            y1 - box_height * PAD_Y
        )
    )

    x2 = int(
        min(
            w,
            x2 + box_width * PAD_X
        )
    )

    y2 = int(
        min(
            h,
            y2 + box_height * PAD_Y
        )
    )

    crop = frame[
        y1:y2,
        x1:x2
    ]

    return crop


# ============================================================
# CROP QUALITY SCORE
# ============================================================

def quality_score(crop):

    if crop is None:
        return 0.0

    if crop.size == 0:
        return 0.0

    gray = cv2.cvtColor(
        crop,
        cv2.COLOR_BGR2GRAY
    )

    # Sharpness
    sharpness = cv2.Laplacian(
        gray,
        cv2.CV_64F
    ).var()

    # Area
    height, width = gray.shape

    area = width * height

    # Aspect ratio
    aspect_ratio = width / max(
        height,
        1
    )

    if 2.5 <= aspect_ratio <= 6.5:
        aspect_score = 1.0
    else:
        aspect_score = 0.5

    score = (
        0.50 * min(
            sharpness / 1000.0,
            1.0
        )
        +
        0.30 * min(
            area / 30000.0,
            1.0
        )
        +
        0.20 * aspect_score
    )

    return float(score)


# ============================================================
# RAPIDOCR
# ============================================================


def run_ocr(ocr, crop):
    if crop is None or crop.size == 0:
        return []

    height, width = crop.shape[:2]
    if height <= 0 or width <= 0:
        return []

    # Upscale small crops conservatively.
    if height < 64:
        scale = min(2.0, 64.0 / height)
        crop = cv2.resize(
            crop,
            None,
            fx=scale,
            fy=scale,
            interpolation=cv2.INTER_CUBIC,
        )

    # Limit OCR input dimensions to reduce memory usage.
    height, width = crop.shape[:2]
    max_dimension = 640
    scale = min(1.0, max_dimension / max(height, width))

    if scale < 1.0:
        crop = cv2.resize(
            crop,
            None,
            fx=scale,
            fy=scale,
            interpolation=cv2.INTER_AREA,
        )

    
    crop = np.ascontiguousarray(crop)

    try:
        result, _ = ocr(crop)
    except Exception as exc:
        print(f"RapidOCR failed for crop {crop.shape}: {exc}")
        return []

    if not result:
        return []

    outputs = []
    for item in result:
        if len(item) < 3:
            continue

        _, text, confidence = item
        text = clean_text(text)

        if not text:
            continue

        outputs.append({
            "text": text,
            "confidence": float(confidence),
        })

    return outputs


# ============================================================
# CREATE EVENT TIMESTAMP
# ============================================================

def create_timestamp(
    frame_number,
    fps,
    video_start_time
):

    seconds = frame_number / fps

    timestamp = (
        video_start_time
        +
        timedelta(
            seconds=seconds
        )
    )

    return timestamp.isoformat(
        timespec="seconds"
    ).replace(
        "+00:00",
        "Z"
    )


# ============================================================
# PROCESS CAMERA
# ============================================================

def process_camera(camera_id, video_path, model, ocr):
    with tempfile.TemporaryDirectory(prefix="citytrack-crops-") as crop_dir:
        if USE_CLOUD_ONNX:
            model.reset()
        try:
            return _process_camera(camera_id, video_path, model, ocr, crop_dir)
        finally:
            if USE_CLOUD_ONNX:
                model.release()
                ocr.release()


def _process_camera(camera_id, video_path, model, ocr, crop_dir):

    print()
    print("=" * 70)
    print(camera_id)
    print("=" * 70)

    print(
        "Video:",
        os.path.basename(
            video_path
        )
    )

    if USE_CLOUD_ONNX and hasattr(cv2, "CAP_PROP_N_THREADS"):
        cap = cv2.VideoCapture(video_path, cv2.CAP_FFMPEG,
                               [cv2.CAP_PROP_N_THREADS, 1])
        if not cap.isOpened():
            cap.release()
            cap = cv2.VideoCapture(video_path)
    else:
        cap = cv2.VideoCapture(video_path)

    if not cap.isOpened():

        print(
            "ERROR: Could not open video:"
        )

        print(
            video_path
        )

        return []

    fps = cap.get(
        cv2.CAP_PROP_FPS
    )

    if fps <= 0:
        fps = 30.0

    video_start_time = datetime.fromtimestamp(
        os.path.getmtime(video_path),
        tz=timezone.utc
    )

    total_frames = int(
        cap.get(
            cv2.CAP_PROP_FRAME_COUNT
        )
    )

    print(
        "Frames:",
        total_frames
    )

    print(
        "FPS:",
        fps
    )

    # ========================================================
    # TRACK DATA
    #
    # Every detected plate track is retained internally.
    # OCR failure does NOT delete the track.
    # ========================================================

    track_data = defaultdict(
        lambda: {
            "detections": 0,
            "best_crops": []
        }
    )

    frame_number = 0

    total_detections = 0

    # ========================================================
    # TRACK 1
    # NUMBER PLATE DETECTION + BYTETRACK
    # ========================================================

    while True:

        ret, frame = cap.read()

        if not ret:
            break

        if frame_number % FRAME_STRIDE != 0:
            frame_number += 1
            continue

        if USE_CLOUD_ONNX:
            xyxy, confidences, track_ids = model.track(frame)
        else:
            results = model.track(
                frame,
                persist=True,
                tracker="bytetrack.yaml",
                conf=CONF_THRESHOLD,
                imgsz=IMG_SIZE,
                device=DEVICE,
                verbose=False
            )

            if not results:

                frame_number += 1

                continue

            result = results[0]

            if result.boxes is None:

                frame_number += 1

                continue

            boxes = result.boxes

            if boxes.xyxy is None:

                frame_number += 1

                continue

            xyxy = (
                boxes.xyxy
                .cpu()
                .numpy()
            )

            confidences = (
                boxes.conf
                .cpu()
                .numpy()
            )

            if boxes.id is not None:

                track_ids = (
                    boxes.id
                    .cpu()
                    .numpy()
                    .astype(int)
                )

            else:

                track_ids = (
                    [None]
                    * len(xyxy)
                )

        # ====================================================
        # STORE EVERY DETECTION
        # ====================================================

        for detection_index, (box, detector_confidence, track_id) in enumerate(
            zip(xyxy, confidences, track_ids)
        ):
            if track_id is None or int(track_id) < 0:
                track_id = -(total_detections + 1)
            else:
                track_id = int(track_id)

            total_detections += 1

            track_data[
                track_id
            ]["detections"] += 1

            crop = crop_with_padding(
                frame,
                box
            )

            if crop is None:
                continue

            if crop.size == 0:
                continue

            quality = quality_score(
                crop
            )

            
            
            crop_list = track_data[track_id]["best_crops"]
            if len(crop_list) >= BEST_CROPS and quality <= crop_list[-1]["quality"]:
                continue

            # Lossless, disk-backed crops; retain no reference to the full frame.
            crop_path = os.path.join(crop_dir, f"{total_detections}.png")
            if not cv2.imwrite(crop_path, crop):
                raise OSError(f"Could not save a temporary plate crop: {crop_path}")
            crop_list.append({
                "frame": frame_number,
                "detector_confidence": float(detector_confidence),
                "quality": quality,
                "crop_path": crop_path,
            })
            crop_list.sort(key=lambda item: item["quality"], reverse=True)
            for obsolete in crop_list[BEST_CROPS:]:
                os.remove(obsolete["crop_path"])
            del crop_list[BEST_CROPS:]



        frame_number += 1

    cap.release()
    # Never hold both ONNX detection and OCR models in memory at once.
    if USE_CLOUD_ONNX:
        # Last frame/crop and decoded tensors are no longer needed.
        frame = crop = None
        model.release()

    print()
    print(
        "Total plate detections:",
        total_detections
    )

    print(
        "Detected plate tracks:",
        len(track_data)
    )

    # ========================================================
    # TRACK 2
    # OCR ON EACH TRACK
    # ========================================================

    camera_results = []

    for track_id in sorted(
        track_data.keys()
    ):

        data = track_data[
            track_id
        ]

        detections = data[
            "detections"
        ]

        crops = data[
            "best_crops"
        ]

        # ----------------------------------------------------
        # SORT CROPS BY QUALITY
        # ----------------------------------------------------

        crops = sorted(
            crops,
            key=lambda x:
                x["quality"],
            reverse=True
        )

        crops = crops[
            :BEST_CROPS
        ]

        print()
        print("-" * 60)

        print(
            f"Track {track_id:04d} "
            f"| detections={detections} "
            f"| OCR crops={len(crops)}"
        )

        # ----------------------------------------------------
        # OCR RESULTS
        # ----------------------------------------------------

        ocr_results = []

        for item in crops:

            if USE_CLOUD_ONNX:
                # Load outside run_ocr's per-crop exception handler so a
                # missing/broken OCR model fails the job instead of silently
                # producing zero recognized plates.
                ocr.load()
            crop = cv2.imread(item["crop_path"], cv2.IMREAD_COLOR)
            if crop is None:
                raise OSError(f"Could not read a temporary plate crop: {item['crop_path']}")
            results = run_ocr(ocr, crop)
            del crop
            os.remove(item["crop_path"])

            for result in results:

                text = result[
                    "text"
                ]

                confidence = result[
                    "confidence"
                ]

                print(
                    f"  frame={item['frame']:06d} "
                    f"| OCR={text} "
                    f"| conf={confidence:.3f}"
                )

                ocr_results.append(
                    {
                        "text": text,
                        "confidence":
                            confidence,
                        "frame":
                            item["frame"]
                    }
                )

        # ----------------------------------------------------
        # ONLY VALID OCR RESULTS
        # ----------------------------------------------------

        valid_ocr = []
        for item in ocr_results:
            candidate = normalize_plate_candidate(item["text"])
            if item["confidence"] >= MIN_OCR_CONF and candidate:
                valid_ocr.append({**item, "text": candidate})

        # ----------------------------------------------------
        # OCR SUCCESS
        # ----------------------------------------------------

        if valid_ocr:

            plate_counter = Counter(
                item["text"]
                for item in valid_ocr
            )

            best_plate, support = (
                plate_counter
                .most_common(1)[0]
            )

            matching_confidences = [
                item["confidence"]
                for item in valid_ocr
                if item["text"]
                == best_plate
            ]

            best_confidence = max(
                matching_confidences
            )

            # ------------------------------------------------
            # Select the frame that produced the best
            # recognition of this plate.
            # ------------------------------------------------

            best_match = max(
                (
                    item
                    for item in valid_ocr
                    if item["text"]
                    == best_plate
                ),
                key=lambda x:
                    x["confidence"]
            )

            best_frame = best_match[
                "frame"
            ]

            timestamp = create_timestamp(
                best_frame,
                fps,
                video_start_time
            )

            print()

            print(
                f"  OCR RESULT: "
                f"{best_plate} "
                f"| support={support} "
                f"| confidence="
                f"{best_confidence:.3f}"
            )

            camera_results.append(
                {
                    "camera_id":
                        camera_id,

                    "track_id":
                        track_id,

                    "plate_number":
                        best_plate,

                    "timestamp":
                        timestamp,

                    "video_name":
                        source_video_name(video_path),

                    "video_id":
                        source_video_id(video_path),

                    "confidence":
                        round(
                            best_confidence,
                            4
                        )
                }
            )

        # ----------------------------------------------------
        # OCR FAILURE
        #
        # Nothing is saved to the final JSON.
        # ----------------------------------------------------

        else:

            print()

            print(
                "  OCR RESULT: "
                "NOT RECOGNIZED"
            )

    tracked_results = [
        event
        for event in camera_results
        if event["track_id"] >= 0
    ]
    untracked_by_plate = {}
    for event in camera_results:
        if event["track_id"] < 0:
            previous = untracked_by_plate.get(event["plate_number"])
            if previous is None or event["confidence"] > previous["confidence"]:
                untracked_by_plate[event["plate_number"]] = event

    return sorted(
        [*tracked_results, *untracked_by_plate.values()],
        key=lambda event: event["timestamp"]
    )


# ============================================================
# PUBLISH EVENTS TO KAFKA
# ============================================================

def publish_to_kafka(events):
    # The Render web service has no local Kafka broker. Preserve Kafka locally.
    default_kafka = "false" if os.getenv("RENDER", "").lower() == "true" else "true"
    if os.getenv("ANPR_ENABLE_KAFKA", default_kafka).lower() not in {"1", "true", "yes"}:
        print("Kafka publishing disabled; JSON results retained.", flush=True)
        return


    if not events:

        print()
        print(
            "No recognized events to publish to Kafka."
        )

        return

    print()
    print("=" * 70)
    print("KAFKA PUBLISHING")
    print("=" * 70)

    print(
        "Kafka server:",
        KAFKA_SERVER
    )

    print(
        "Kafka topic:",
        KAFKA_TOPIC
    )

    from kafka import KafkaProducer
    producer = KafkaProducer(
        bootstrap_servers=KAFKA_SERVER,
        value_serializer=lambda value:
            json.dumps(value).encode("utf-8")
    )

    try:

        for event in events:

            producer.send(
                KAFKA_TOPIC,
                event
            )

            print(
                f"Published: "
                f"{event['event_id']} | "
                f"{event['plate_number']}"
            )

        producer.flush()

        print()
        print(
            f"Successfully published "
            f"{len(events)} event(s) to Kafka."
        )

    finally:

        producer.close()


# ============================================================
# MAIN
# ============================================================

def main():

    os.makedirs(
        OUTPUT_DIR,
        exist_ok=True
    )

    print()
    print("=" * 70)
    print(
        "FINAL TRACK 1 + TRACK 2 ANPR PIPELINE"
    )
    print("=" * 70)

    # ========================================================
    # FIND ALL VIDEOS
    # ========================================================

    video_paths = find_videos()

    if not video_paths:

        print()
        print(
            "No supported videos found in:"
        )

        print(
            VIDEO_DIR
        )

        print()
        print(
            "Supported formats:",
            ", ".join(
                VIDEO_EXTENSIONS
            )
        )

        return

    print()
    print(
        "Videos found:",
        len(video_paths)
    )

    for index, video_path in enumerate(
        video_paths,
        start=1
    ):

        camera_id = camera_id_from_video(video_path, index)
        print(
            f"  {camera_id}: "
            f"{os.path.basename(video_path)}"
        )

    # ========================================================
    # LOAD MODELS
    # ========================================================

    print()
    print(
        "Loading YOLO model..."
    )

    print(
        f"Inference device: {DEVICE} | image size: {IMG_SIZE} | frame stride: {FRAME_STRIDE}"
    )

    if USE_CLOUD_ONNX:
        print("Using low-memory ONNX CPU engine", flush=True)
        model = CloudPlateDetector(MODEL_PATH, CONF_THRESHOLD)
        ocr = LazyOCR()
    else:
        model = YOLO(
            MODEL_PATH
        )

        if torch is not None and torch.cuda.is_available() and DEVICE.startswith("cuda"):
            model.to(DEVICE)
            print("YOLO is using GPU:", torch.cuda.get_device_name(0))
        elif torch is None or not torch.cuda.is_available():
            print("CUDA unavailable; YOLO will use CPU")
        else:
            print("YOLO is using CPU")

        print(
            "Loading RapidOCR..."
        )

        ocr = RapidOCR()

    # ========================================================
    # PROCESS ALL CAMERAS
    # ========================================================

    all_camera_results = []

    for index, video_path in enumerate(
        video_paths,
        start=1
    ):

        camera_id = camera_id_from_video(video_path, index)

        results = process_camera(
            camera_id,
            video_path,
            model,
            ocr
        )

        all_camera_results.extend(
            results
        )

    all_camera_results = deduplicate_detection_events(all_camera_results)

    # ========================================================
    # CREATE FINAL EVENTS
    #
    # EXACT FINAL JSON SCHEMA:
    #
    # event_id
    # camera_id
    # vehicle_id
    # plate_number
    # timestamp
    # latitude
    # longitude
    # confidence
    #
    # ONLY RECOGNIZED PLATES ARE SAVED.
    # ========================================================

    events = []

    event_index = 1

    for item in all_camera_results:

        camera_metadata = CAMERA_METADATA.get(item["camera_id"], {})
        event = {
            "event_id": f"EVT_{event_index:06d}",
            "camera_id": item["camera_id"],
            "vehicle_id": f"track_{item['track_id']:04d}",
            "plate_number": item["plate_number"],
            "timestamp": item["timestamp"],
            "video_name": item["video_name"],
            "video_id": item["video_id"],
            "confidence": item["confidence"]
        }
        if "latitude" in camera_metadata and "longitude" in camera_metadata:
            event["latitude"] = camera_metadata["latitude"]
            event["longitude"] = camera_metadata["longitude"]
        events.append(event)

        event_index += 1

    # ========================================================
    # FINAL JSON
    #
    # No project metadata.
    # No UNKNOWN records.
    # No OCR status.
    # No support count.
    # No detection count.
    # ========================================================

    with open(
        JSON_PATH + ".tmp",
        "w",
        encoding="utf-8"
    ) as file:

        json.dump(
            events,
            file,
            indent=2
        )
    os.replace(JSON_PATH + ".tmp", JSON_PATH)

    # ========================================================
    # FINAL RESULTS
    # ========================================================

    print()
    print("=" * 70)
    print("FINAL RESULTS")
    print("=" * 70)

    for event in events:

        print(
            f"{event['event_id']} | "
            f"{event['camera_id']} | "
            f"{event['vehicle_id']} | "
            f"{event['plate_number']} | "
            f"{event['timestamp']} | "
            f"confidence="
            f"{event['confidence']:.3f}"
        )

    print()
    print(
        "Videos processed:",
        len(video_paths)
    )

    print(
        "Recognized plate events saved:",
        len(events)
    )

    print()
    print(
        "JSON saved:",
        JSON_PATH
    )

    print("=" * 70)

    # ========================================================
    # KAFKA
    # ========================================================

    publish_to_kafka(
        events
    )


# ============================================================
# START
# ============================================================

if __name__ == "__main__":
    main()