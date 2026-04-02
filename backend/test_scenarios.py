import json
import urllib.request

BASE_URL = "http://localhost:5000"


def post_json(path: str, payload: dict):
    data = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        f"{BASE_URL}{path}",
        data=data,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=10) as response:
        return json.loads(response.read().decode("utf-8"))


def run_case(name: str, iv_level: float, drip_rate: float):
    post_json("/data", {"iv_level": iv_level, "drip_rate": drip_rate})
    prediction = post_json("/predict", {})
    print(
        f"{name}: status={prediction['status']}, "
        f"remaining_time={prediction['remaining_time']}, anomaly={prediction.get('anomaly')}"
    )


if __name__ == "__main__":
    print("Running IV drip test scenarios...")
    run_case("Normal flow", 90.0, 6.0)
    run_case("Warning", 45.0, 5.0)
    run_case("Emergency", 12.0, 3.0)
    run_case("Blockage", 20.0, 0.0)
    run_case("Anomaly candidate", 98.0, 1.2)
