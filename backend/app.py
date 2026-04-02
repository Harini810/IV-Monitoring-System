import os
from typing import Optional

import joblib
import numpy as np
from flask import Flask, jsonify, request
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

MODEL_PATH = os.path.join(os.path.dirname(__file__), "model.pkl")
ANOMALY_MODEL_PATH = os.path.join(os.path.dirname(__file__), "anomaly_model.pkl")
latest_payload = {
    "iv_level": 100.0,
    "drip_rate": 6.0,
}


def load_model() -> Optional[object]:
    if not os.path.exists(MODEL_PATH):
        print("Model not found. Falling back to formula prediction.")
        return None
    try:
        return joblib.load(MODEL_PATH)
    except Exception as exc:
        print(f"Error loading model: {exc}. Using fallback prediction.")
        return None


model = load_model()


def load_anomaly_model() -> Optional[object]:
    if not os.path.exists(ANOMALY_MODEL_PATH):
        print("Anomaly model not found. Defaulting anomaly to false.")
        return None
    try:
        return joblib.load(ANOMALY_MODEL_PATH)
    except Exception as exc:
        print(f"Error loading anomaly model: {exc}. Defaulting anomaly to false.")
        return None


anomaly_model = load_anomaly_model()


def predict_remaining_time(iv_level: float, drip_rate: float) -> float:
    if drip_rate <= 0:
        return 0.0

    if model is None:
        return round(iv_level / drip_rate, 2)

    features = np.array([[iv_level, drip_rate]])
    predicted = float(model.predict(features)[0])
    return round(max(predicted, 0.0), 2)


def detect_anomaly(iv_level: float, drip_rate: float) -> bool:
    if anomaly_model is None:
        return False
    features = np.array([[iv_level, drip_rate]])
    result = int(anomaly_model.predict(features)[0])
    return result == -1


def get_status(remaining_time: float, drip_rate: float, anomaly: bool) -> str:
    if drip_rate == 0:
        return "BLOCKAGE"
    if anomaly:
        return "ANOMALY"
    if remaining_time > 10:
        return "NORMAL"
    if remaining_time > 5:
        return "WARNING"
    return "EMERGENCY"


def validate_payload(payload):
    if not isinstance(payload, dict):
        return False, "Invalid JSON payload"
    if "iv_level" not in payload or "drip_rate" not in payload:
        return False, "Both iv_level and drip_rate are required"
    return True, ""


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok"})

@app.route("/", methods=["GET"])
def root():
    return jsonify(
        {
            "message": "IV Drip backend running",
            "health": "/health",
            "data": "/data",
            "predict": "/predict",
        }
    )

@app.route("/data", methods=["POST"])
def receive_data():
    global latest_payload
    payload = request.get_json(silent=True)
    valid, message = validate_payload(payload)
    if not valid:
        return jsonify({"error": message}), 400

    try:
        iv_level = float(payload["iv_level"])
        drip_rate = float(payload["drip_rate"])
    except (TypeError, ValueError):
        return jsonify({"error": "iv_level and drip_rate must be numeric"}), 400

    latest_payload = {"iv_level": max(iv_level, 0.0), "drip_rate": max(drip_rate, 0.0)}
    return jsonify({"message": "Sensor data received", "data": latest_payload}), 200


@app.route("/predict", methods=["POST"])
def predict():
    payload = request.get_json(silent=True)
    if payload is None or payload == {}:
        payload = latest_payload

    valid, message = validate_payload(payload)
    if not valid:
        return jsonify({"error": message}), 400

    try:
        iv_level = max(float(payload["iv_level"]), 0.0)
        drip_rate = max(float(payload["drip_rate"]), 0.0)
    except (TypeError, ValueError):
        return jsonify({"error": "iv_level and drip_rate must be numeric"}), 400

    remaining_time = predict_remaining_time(iv_level, drip_rate)
    anomaly = detect_anomaly(iv_level, drip_rate)
    status = get_status(remaining_time, drip_rate, anomaly)

    return jsonify(
        {
            "iv_level": iv_level,
            "drip_rate": drip_rate,
            "remaining_time": remaining_time,
            "status": status,
            "anomaly": anomaly,
            "alert_level": status,
        }
    )


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
