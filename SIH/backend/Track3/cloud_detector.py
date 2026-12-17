"""Low-memory CPU inference for CityTrack's exported YOLO detection model."""
import ast
import gc
import os

import cv2
import numpy as np


def release_memory():
    gc.collect()
    if os.name == "posix":
        try:
            import ctypes
            ctypes.CDLL(None).malloc_trim(0)
        except (AttributeError, OSError):
            pass


def session_for(path):
    import onnxruntime as ort

    options = ort.SessionOptions()
    options.intra_op_num_threads = 1
    options.inter_op_num_threads = 1
    options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
    options.enable_cpu_mem_arena = False
    options.enable_mem_pattern = False
    return ort.InferenceSession(str(path), sess_options=options,
                                providers=["CPUExecutionProvider"])


def overlap(box, boxes):
    if not len(boxes):
        return np.empty(0, dtype=np.float32)
    intersection = np.maximum(0, np.minimum(box[2:], boxes[:, 2:]) -
                              np.maximum(box[:2], boxes[:, :2])).prod(axis=1)
    area = np.maximum(0, box[2:] - box[:2]).prod()
    areas = np.maximum(0, boxes[:, 2:] - boxes[:, :2]).prod(axis=1)
    return intersection / np.maximum(area + areas - intersection, 1e-6)


def nms(boxes, scores, threshold=0.45, limit=300):
    order = scores.argsort()[::-1][:3000]
    kept = []
    while len(order) and len(kept) < limit:
        selected = order[0]
        kept.append(selected)
        order = order[1:]
        order = order[overlap(boxes[selected], boxes[order]) <= threshold]
    return np.asarray(kept, dtype=np.int64)


def letterbox(frame, height, width):
    source_height, source_width = frame.shape[:2]
    scale = min(width / source_width, height / source_height)
    resized_width = max(1, round(source_width * scale))
    resized_height = max(1, round(source_height * scale))
    resized = cv2.resize(frame, (resized_width, resized_height),
                         interpolation=cv2.INTER_LINEAR)
    left = (width - resized_width) // 2
    top = (height - resized_height) // 2
    canvas = np.full((height, width, 3), 114, dtype=np.uint8)
    canvas[top:top + resized_height, left:left + resized_width] = resized
    tensor = np.ascontiguousarray(canvas[:, :, ::-1].transpose(2, 0, 1),
                                  dtype=np.float32)[None] / np.float32(255)
    return tensor, left, top, resized_width / source_width, resized_height / source_height


def decode_output(output, classes, geometry, frame_shape, confidence, end2end=False):
    raw = np.asarray(output)
    if raw.ndim != 3 or raw.shape[0] != 1:
        raise ValueError(f"Unsupported YOLO ONNX output: {raw.shape}")
    raw = raw[0]
    if end2end:
        if raw.shape[-1] != 6:
            raise ValueError(f"Unsupported end-to-end output: {raw.shape}")
        boxes, scores = raw[:, :4], raw[:, 4]
    else:
        features = 4 + classes
        if raw.shape[0] == features:
            raw = raw.T
        elif raw.shape[1] != features:
            raise ValueError(f"Expected {features} features, got {raw.shape}. Export a YOLO detection model without NMS.")
        scores = raw[:, 4:].max(axis=1)
        center = raw[:, :4]
        boxes = np.column_stack((center[:, :2] - center[:, 2:] / 2,
                                 center[:, :2] + center[:, 2:] / 2))
    valid = np.isfinite(scores) & (scores >= confidence) & np.isfinite(boxes).all(axis=1)
    boxes, scores = boxes[valid].copy(), scores[valid].copy()
    left, top, sx, sy = geometry
    boxes[:, [0, 2]] = (boxes[:, [0, 2]] - left) / sx
    boxes[:, [1, 3]] = (boxes[:, [1, 3]] - top) / sy
    boxes[:, [0, 2]] = boxes[:, [0, 2]].clip(0, frame_shape[1])
    boxes[:, [1, 3]] = boxes[:, [1, 3]].clip(0, frame_shape[0])
    valid = (boxes[:, 2] > boxes[:, 0]) & (boxes[:, 3] > boxes[:, 1])
    boxes, scores = boxes[valid], scores[valid]
    keep = nms(boxes, scores)
    return boxes[keep], scores[keep]


class PlateTracker:
    """Lightweight spatial association for sampled frames; no PyTorch or ReID."""
    def __init__(self):
        self.reset()

    def reset(self):
        self.active = {}
        self.step = 0
        self.next_id = 1

    def update(self, boxes, scores):
        self.step += 1
        self.active = {key: value for key, value in self.active.items()
                       if self.step - value[2] <= 3}
        ids = np.empty(len(boxes), dtype=np.int64)
        available = set(self.active)
        for index in scores.argsort()[::-1]:
            box = boxes[index]
            center = (box[:2] + box[2:]) / 2
            best_id, best_score = None, -1.0
            for key in sorted(available):
                prior, velocity, seen = self.active[key]
                gap = self.step - seen
                prediction = prior + np.tile(velocity * gap, 2)
                iou = float(overlap(box, prediction[None])[0])
                predicted_center = (prediction[:2] + prediction[2:]) / 2
                scale = max(float(np.linalg.norm(prior[2:] - prior[:2])), 10.0)
                distance = float(np.linalg.norm(center - predicted_center)) / scale
                prior_size = np.maximum(prior[2:] - prior[:2], 1)
                ratio = (box[2:] - box[:2]) / prior_size
                if not ((iou >= 0.15 or distance < 0.9) and
                        np.all((ratio >= 0.45) & (ratio <= 2.2))):
                    continue
                score = 2 * iou + max(0, 1 - distance)
                if score > best_score:
                    best_id, best_score = key, score
            if best_id is None:
                best_id = self.next_id
                self.next_id += 1
                velocity = np.zeros(2, dtype=np.float32)
            else:
                available.remove(best_id)
                prior, old_velocity, seen = self.active[best_id]
                prior_center = (prior[:2] + prior[2:]) / 2
                velocity = (center - prior_center) / (self.step - seen)
                velocity = 0.7 * velocity + 0.3 * old_velocity
            self.active[best_id] = (box.copy(), velocity, self.step)
            ids[index] = best_id
        return ids


class CloudPlateDetector:
    def __init__(self, path, confidence=0.20):
        self.path = path
        self.confidence = confidence
        self.session = None
        self.tracker = PlateTracker()

    def reset(self):
        self.tracker.reset()

    def _load(self):
        if self.session is not None:
            return
        if not os.path.isfile(self.path):
            raise FileNotFoundError(f"Missing ONNX model: {self.path}")
        session = session_for(self.path)
        inp = session.get_inputs()[0]
        shape = inp.shape
        if (len(shape) != 4 or shape[:2] != [1, 3] or
                not all(isinstance(v, int) and v > 0 for v in shape[2:]) or
                inp.type != "tensor(float)"):
            raise ValueError(f"Expected static float32 NCHW YOLO input; got {shape}, {inp.type}")
        metadata = session.get_modelmeta().custom_metadata_map
        names = ast.literal_eval(metadata.get("names", "{}"))
        if not isinstance(names, (dict, list)) or not names:
            raise ValueError("Exported YOLO model is missing class-name metadata.")
        if metadata.get("task", "detect") != "detect":
            raise ValueError("CityTrack requires a YOLO object detection model.")
        self.classes = len(names)
        self.end2end = str(metadata.get("end2end", "false")).lower() == "true"
        if not self.end2end:
            try:
                args = ast.literal_eval(metadata.get("args", "{}"))
                if isinstance(args, dict) and args.get("nms"):
                    raise ValueError("Export the model with nms=False.")
            except (SyntaxError, TypeError):
                pass
        self.input_name = inp.name
        self.height, self.width = shape[2:]
        self.session = session
        print(f"ONNX CPU detector loaded: {self.width}x{self.height}, {self.classes} class(es)", flush=True)

    def detect(self, frame):
        self._load()
        tensor, *geometry = letterbox(frame, self.height, self.width)
        raw = self.session.run(None, {self.input_name: tensor})
        if len(raw) != 1:
            raise ValueError("Expected one YOLO detection output.")
        return decode_output(raw[0], self.classes, geometry, frame.shape,
                             self.confidence, self.end2end)

    def track(self, frame):
        boxes, scores = self.detect(frame)
        return boxes, scores, self.tracker.update(boxes, scores)

    def release(self):
        self.session = None
        release_memory()


class LazyOCR:
    """Load OCR only after the detector session has been released."""
    def __init__(self):
        self.engine = None

    def load(self):
        if self.engine is None:
            from rapidocr_onnxruntime import RapidOCR
            self.engine = RapidOCR(intra_op_num_threads=1, inter_op_num_threads=1)
            print("Low-memory RapidOCR loaded", flush=True)

    def __call__(self, crop):
        self.load()
        return self.engine(crop)

    def release(self):
        self.engine = None
        release_memory()
