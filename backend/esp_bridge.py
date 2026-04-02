import argparse
import json
import re
import time
import urllib.error
import urllib.request


def fetch_html(url: str, timeout: int = 5) -> str:
    with urllib.request.urlopen(url, timeout=timeout) as response:
        return response.read().decode("utf-8", errors="ignore")


def extract_value(pattern: str, html: str):
    match = re.search(pattern, html, flags=re.IGNORECASE | re.DOTALL)
    if not match:
        return None
    return match.group(1)


def parse_metrics(
    html: str,
    iv_multiplier: float = 1.0,
    iv_offset: float = 0.0,
    drip_multiplier: float = 1.0,
    drip_offset: float = 0.0,
):
    # Matches lines from client dashboard:
    # "<div class='lbl'>IV Level</div> ... <div class='val'>10<span class='unit'>ml</span>"
    # "<div class='lbl'>Drip Rate</div> ... <div class='val'>0<span class='unit'>/2s</span>"
    iv_raw = extract_value(
        r"IV\s*Level</div>\s*<div class='val'[^>]*>\s*([0-9]+(?:\.[0-9]+)?)", html
    )
    drip_raw = extract_value(
        r"Drip\s*Rate</div>\s*<div class='val'[^>]*>\s*([0-9]+(?:\.[0-9]+)?)", html
    )

    if iv_raw is None or drip_raw is None:
        return None

    # Use configurable calibration so both sides can match exactly.
    iv_level = float(iv_raw) * iv_multiplier + iv_offset
    drip_rate = float(drip_raw) * drip_multiplier + drip_offset
    return {"iv_level": iv_level, "drip_rate": drip_rate}


def post_json(url: str, payload: dict, timeout: int = 5):
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        url, data=data, headers={"Content-Type": "application/json"}, method="POST"
    )
    with urllib.request.urlopen(req, timeout=timeout) as response:
        return response.status


def run_bridge(
    source_url: str,
    backend_data_url: str,
    interval_seconds: float,
    iv_multiplier: float,
    iv_offset: float,
    drip_multiplier: float,
    drip_offset: float,
):
    print(f"Starting ESP bridge: {source_url} -> {backend_data_url}")
    print(f"Polling interval: {interval_seconds}s")
    while True:
        try:
            html = fetch_html(source_url)
            metrics = parse_metrics(
                html,
                iv_multiplier=iv_multiplier,
                iv_offset=iv_offset,
                drip_multiplier=drip_multiplier,
                drip_offset=drip_offset,
            )
            if metrics is None:
                print("Could not parse metrics from ESP dashboard HTML.")
            else:
                status = post_json(backend_data_url, metrics)
                print(
                    f"Pushed data | iv_level={metrics['iv_level']:.2f}, "
                    f"drip_rate={metrics['drip_rate']:.2f}, http={status}"
                )
        except urllib.error.URLError as exc:
            print(f"Network error: {exc}")
        except Exception as exc:
            print(f"Bridge error: {exc}")

        time.sleep(interval_seconds)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Bridge client ESP dashboard values to Flask backend /data endpoint."
    )
    parser.add_argument(
        "--source-url",
        default="http://192.168.4.1/",
        help="Client ESP dashboard URL (default: http://192.168.4.1/)",
    )
    parser.add_argument(
        "--backend-data-url",
        default="http://127.0.0.1:5000/data",
        help="Flask /data endpoint (default: http://127.0.0.1:5000/data)",
    )
    parser.add_argument(
        "--interval",
        type=float,
        default=3.0,
        help="Polling interval in seconds (default: 3)",
    )
    parser.add_argument(
        "--iv-multiplier",
        type=float,
        default=1.0,
        help="Scale factor for IV level from source dashboard (default: 1.0)",
    )
    parser.add_argument(
        "--iv-offset",
        type=float,
        default=0.0,
        help="Offset added to IV level after scaling (default: 0.0)",
    )
    parser.add_argument(
        "--drip-multiplier",
        type=float,
        default=1.0,
        help="Scale factor for drip rate from source dashboard (default: 1.0)",
    )
    parser.add_argument(
        "--drip-offset",
        type=float,
        default=0.0,
        help="Offset added to drip rate after scaling (default: 0.0)",
    )
    args = parser.parse_args()
    run_bridge(
        args.source_url,
        args.backend_data_url,
        args.interval,
        args.iv_multiplier,
        args.iv_offset,
        args.drip_multiplier,
        args.drip_offset,
    )
