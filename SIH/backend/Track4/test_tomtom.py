import os
import httpx
from dotenv import load_dotenv

load_dotenv()

API_KEY = os.getenv("TOMTOM_API_KEY")

print("API key loaded:", bool(API_KEY))

if not API_KEY:
    raise RuntimeError("TOMTOM_API_KEY not found in .env")

url = (
    "https://api.tomtom.com/"
    "traffic/services/4/"
    "flowSegmentData/absolute/10/json"
)

params = {
    "key": API_KEY,
    "point": "18.5204,73.8567",
    "unit": "KMPH",
}

print("Requesting TomTom traffic data...")

response = httpx.get(
    url,
    params=params,
    timeout=20
)

print("Status:", response.status_code)
print("Response:")
print(response.text)