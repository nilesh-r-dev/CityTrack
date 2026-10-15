
import cv2
from rapidocr_onnxruntime import RapidOCR

ocr = RapidOCR()

# Create a small test image
image = 255 * __import__("numpy").ones((80, 240, 3), dtype="uint8")

print("Testing RapidOCR...")
result, _ = ocr(image)
print("OCR test completed successfully.")
print("Result:", result)
