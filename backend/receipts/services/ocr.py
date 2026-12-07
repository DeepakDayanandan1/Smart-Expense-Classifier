"""
OpenCV Image Preprocessing + RapidOCR Extraction Service.
Thread-safe and concurrency-bounded so multiple simultaneous users never overload memory or crash.
"""
import re
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Optional

import cv2
import numpy as np
from rapidocr_onnxruntime import RapidOCR

_ocr_engine: Optional[RapidOCR] = None
_engine_lock = threading.Lock()
# Cap concurrent heavy OCR inferences to 3 so 5-20+ concurrent requests queue cleanly instead of OOMing
_ocr_semaphore = threading.BoundedSemaphore(value=3)


def get_ocr_engine() -> RapidOCR:
    """Thread-safe singleton RapidOCR loader."""
    global _ocr_engine
    if _ocr_engine is None:
        with _engine_lock:
            if _ocr_engine is None:
                _ocr_engine = RapidOCR()
    return _ocr_engine


def preprocess_image_opencv(image_path: str) -> np.ndarray:
    """
    Preprocess a receipt image using OpenCV:
    1. Upscale low-resolution photos (<1400px wide) or downscale huge photos (>2400px).
    2. Convert to grayscale and smooth paper grain with bilateral filtering.
    3. Normalize uneven camera lighting/shadows using CLAHE.
    4. Crisp text edges with an unsharp mask.
    """
    data = np.fromfile(str(image_path), dtype=np.uint8)
    img = cv2.imdecode(data, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError(f'OpenCV could not decode image at {image_path}')

    height, width = img.shape[:2]
    if width < 1400:
        scale = 1800.0 / float(width)
        img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    elif width > 2400:
        scale = 2000.0 / float(width)
        img = cv2.resize(img, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    denoised = cv2.bilateralFilter(gray, d=5, sigmaColor=35, sigmaSpace=35)

    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    contrasted = clahe.apply(denoised)

    blurred = cv2.GaussianBlur(contrasted, (0, 0), sigmaX=2.0)
    sharpened = cv2.addWeighted(contrasted, 1.4, blurred, -0.4, 0)

    return cv2.cvtColor(sharpened, cv2.COLOR_GRAY2BGR)


def _group_ocr_lines(detections: List[Any]) -> str:
    """Group OCR boxes sitting on the same horizontal row to preserve receipt columns."""
    if not detections:
        return ''

    items = []
    for det in detections:
        box, text, conf = det[0], str(det[1]).strip(), float(det[2])
        if not text:
            continue
        ys = [pt[1] for pt in box]
        xs = [pt[0] for pt in box]
        y_center = sum(ys) / len(ys)
        x_left = min(xs)
        h = max(ys) - min(ys)
        items.append({'y': y_center, 'x': x_left, 'h': max(h, 8.0), 'text': text, 'conf': conf})

    if not items:
        return ''

    items.sort(key=lambda i: i['y'])
    avg_h = sum(i['h'] for i in items) / len(items)
    row_threshold = max(10.0, avg_h * 0.65)

    rows: List[List[Dict[str, Any]]] = []
    for item in items:
        if rows and abs(item['y'] - rows[-1][0]['y']) <= row_threshold:
            rows[-1].append(item)
        else:
            rows.append([item])

    lines = []
    for row in rows:
        row.sort(key=lambda i: i['x'])
        lines.append(' '.join(i['text'] for i in row))

    return '\n'.join(lines).strip()


def extract_amounts_from_ocr(text: str) -> List[float]:
    """Extract unique positive numeric amounts from raw OCR text for total cross-checking."""
    if not text:
        return []

    pattern = re.compile(
        r'(?:₹|¥|Rs\.?|INR|\$|€|£|%)?\s*(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})|\d+(?:\.\d{1,2})?)',
        re.IGNORECASE,
    )
    amounts = set()
    for match in pattern.finditer(text):
        clean_num = match.group(1).replace(',', '')
        try:
            val = float(clean_num)
            if 0 < val < 10_000_000:
                amounts.add(round(val, 2))
        except ValueError:
            continue

    return sorted(amounts, reverse=True)


def perform_ocr(image_path: str) -> Dict[str, Any]:
    """Run OpenCV preprocessing + RapidOCR safely under a concurrency semaphore."""
    start = time.time()
    path_str = str(Path(image_path))

    acquired = _ocr_semaphore.acquire(timeout=45)
    if not acquired:
        return {
            'success': False,
            'error': 'Receipt scanner is currently busy. Please retry in a few seconds.',
            'rawText': '',
            'confidence': 0.0,
            'candidateAmounts': [],
        }

    try:
        processed_img = preprocess_image_opencv(path_str)
        engine = get_ocr_engine()
        result, _ = engine(processed_img)

        if not result:
            result, _ = engine(path_str)

        if not result:
            return {
                'success': False,
                'error': 'No legible text detected in image.',
                'rawText': '',
                'confidence': 0.0,
                'candidateAmounts': [],
            }

        raw_text = _group_ocr_lines(result)
        confidences = [float(det[2]) for det in result if len(det) >= 3]
        avg_conf = round(sum(confidences) / len(confidences), 2) if confidences else 0.85
        candidate_amounts = extract_amounts_from_ocr(raw_text)
        elapsed_ms = int((time.time() - start) * 1000)

        print(f'[OCR] OpenCV + RapidOCR finished in {elapsed_ms}ms ({len(candidate_amounts)} candidate numbers)')

        return {
            'success': True,
            'rawText': raw_text,
            'confidence': avg_conf,
            'candidateAmounts': candidate_amounts,
        }
    except Exception as exc:
        print(f'[OCR] Extraction error: {exc}')
        return {
            'success': False,
            'error': str(exc),
            'rawText': '',
            'confidence': 0.0,
            'candidateAmounts': [],
        }
    finally:
        _ocr_semaphore.release()
