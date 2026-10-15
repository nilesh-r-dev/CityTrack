import asyncio
from tomtom_service import get_traffic


async def main():
    data = await get_traffic(
        18.5204,
        73.8567
    )

    print("\nTomTom Traffic Data")
    print("-------------------")

    print("Current Speed:",
          data["current_speed"], "km/h")

    print("Free Flow Speed:",
          data["free_flow_speed"], "km/h")

    print("Confidence:",
          data["confidence"])

    print("Road Closure:",
          data["road_closure"])

    print("Traffic Intensity:",
          data["intensity"])

    print("Road Coordinates:",
          len(data["coordinates"]))


asyncio.run(main())