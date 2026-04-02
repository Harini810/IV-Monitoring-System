# IV Drip Monitoring System with ML Prediction and Alerts

Complete end-to-end monitoring system with real-time IV telemetry, ML prediction, anomaly detection, multi-level alerts, and automated servo safety control.

## System Architecture

```text
ESP32 Sensors/Simulation
   ↓
Flask Backend APIs (/data, /predict)
   ↓
ML Layer (Gradient Boosting + Isolation Forest)
   ↓
React Dashboard (Realtime cards + chart + alerts)
   ↓
Alerts + Servo Auto-Control (clamp close on prolonged emergency)
```

## Project Structure

```text
iv-drip-system/
  backend/
    app.py
    train.py
    model.pkl
    anomaly_model.pkl
    requirements.txt
  frontend/
    package.json
    vite.config.js
    index.html
    src/
      main.jsx
      App.jsx
      styles.css
      components/
        MetricCard.jsx
        ProgressBar.jsx
        AlertModal.jsx
  esp32/
    code.ino
  README.md
```

## Features List

- Real-time IV monitoring (`iv_level`, `drip_rate`) every 3 seconds
- Remaining infusion time prediction using `GradientBoostingRegressor`
- Multi-level alert system: `NORMAL`, `WARNING`, `EMERGENCY`, `BLOCKAGE`, `ANOMALY`
- Abnormal pattern detection with `IsolationForest`
- Automated flow prevention logic with ESP32 servo clamp
- Realtime trend graph for IV level and drip rate
- Persistent critical safety banner (blinking) + alarm audio on critical states

## Tech Stack

- ESP32 (Arduino/C++)
- Python Flask backend
- scikit-learn (`GradientBoostingRegressor`, `IsolationForest`)
- React + Vite frontend
- Chart.js (`react-chartjs-2`) for visualization

## 1) Backend Setup (Flask + ML)

From `backend` directory:

```bash
python -m venv .venv
source .venv/bin/activate  # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
python train.py
python app.py
```

Server runs at `http://localhost:5000`

### Backend API

- `POST /data`  
  Receives sensor data:
  ```json
  {
    "iv_level": 78.5,
    "drip_rate": 5.2
  }
  ```

- `POST /predict`  
  Predicts remaining time (uses latest `/data` payload if empty body).

  Example response:
  ```json
  {
    "iv_level": 78.5,
    "drip_rate": 5.2,
    "remaining_time": 14.91,
    "status": "NORMAL",
    "anomaly": false,
    "alert_level": "NORMAL"
  }
  ```

### Status Logic

- `remaining_time > 10` -> `NORMAL`
- `5 < remaining_time <= 10` -> `WARNING`
- `remaining_time <= 5` -> `EMERGENCY`
- `drip_rate == 0` -> `BLOCKAGE`
- Isolation Forest outlier -> `ANOMALY`

Priority order:
1. `BLOCKAGE`
2. `ANOMALY`
3. Time-based levels (`NORMAL`/`WARNING`/`EMERGENCY`)

### Fallback Prediction

If the regression model is unavailable:

```python
remaining_time = iv_level / drip_rate
```

## 2) Frontend Setup (React Dashboard)

From `frontend` directory:

```bash
npm install
npm run dev
```

Dashboard URL: `http://localhost:5173`

### Dashboard Capabilities

- Modern light medical UI with animations/icons
- Auto refresh every 3 seconds
- Cards for IV level, drip rate, remaining time, alarm state
- Color-coded status badge
- Alert modals:
  - Emergency popup
  - Blockage popup
  - Smart anomaly popup
- Warning and anomaly inline banners
- Live line chart (IV level + drip rate over time)
- Error handling when backend is disconnected

## 3) ESP32 + Servo Automation

Open `esp32/code.ino` and set:

- `YOUR_WIFI_SSID`
- `YOUR_WIFI_PASSWORD`
- `YOUR_COMPUTER_IP`
- `SERVO_PIN` (if needed for your board/wiring)

### ESP32 Workflow

1. Sends `POST /data` every 3 seconds
2. Calls `POST /predict` to read backend status
3. If status remains `EMERGENCY` continuously for more than 60 seconds:
   - `servo.write(0)` closes clamp (auto stop flow)
4. On non-emergency status:
   - servo reopens (`servo.write(90)`)

## 4) ML Workflow Explanation

### Prediction Model

`train.py` generates synthetic training data and trains:
- Features: `iv_level`, `drip_rate`
- Target: `remaining_time`
- Model: `GradientBoostingRegressor`

Demo-ready explanation:
- We use Gradient Boosting because it captures non-linear relationships between IV level and drip rate, improving remaining-time prediction accuracy in realistic infusion conditions.

### Anomaly Detection Model

`train.py` also trains:
- Model: `IsolationForest`
- Input: same sensor features (`iv_level`, `drip_rate`)
- Output: outlier in normal operating patterns (`anomaly: true/false`)

At runtime, Flask combines both models and sends one enriched response to frontend/ESP32.

## 5) Final Demo Flow (Client Presentation)

1. **Normal state**: high IV level, stable drip -> `NORMAL`
2. **Warning state**: reduce IV/drip trend -> `WARNING`
3. **Emergency state**: remaining time <= 5 -> emergency popup
4. **Blockage state**: drip rate = 0 -> blockage alert
5. **Anomaly state**: unusual input pattern -> smart anomaly alert
6. **Automation state**: keep emergency for >60s -> servo auto-closes clamp

## 6) Quick Validation Steps

1. Start backend (`python app.py`)
2. Start frontend (`npm run dev`)
3. Run ESP32 sketch or manually send test payloads to `/data`
4. Observe live chart, status transitions, and alert behavior

## 6A) Automatic Hardware Bridge (No Client Firmware Change)

If client firmware cannot be changed, use `backend/esp_bridge.py` to read values from client ESP dashboard and forward to your Flask API.

Flow:

```text
Client ESP Dashboard (e.g. http://192.168.4.1)
   ↓  (HTML scrape: IV Level + Drip Rate)
esp_bridge.py
   ↓  POST /data
Flask + ML (/predict)
   ↓
React dashboard
```

Run bridge (new terminal, after backend is running):

```bash
cd backend
python esp_bridge.py --source-url http://192.168.4.1/ --backend-data-url http://127.0.0.1:5000/data --interval 3
```

Notes:
- Keep laptop connected to the client ESP network where `source-url` is reachable.
- For exact value parity with client dashboard, keep default multipliers (no conversion).
- Optional calibration flags if needed:
  - `--iv-multiplier`, `--iv-offset`
  - `--drip-multiplier`, `--drip-offset`
- Example (if you want convert drip `/2s` to per-minute): `--drip-multiplier 30`
- This gives automatic data ingestion into your software without editing client sketch.

## 7) Four Final Layers (Client View)

1. **Accuracy + Intelligence (ML)**
   - Realistic synthetic data regimes in `train.py`
   - Gradient Boosting prediction + formula fallback
   - Isolation Forest for abnormal flow detection
2. **Alerts + Safety**
   - Multi-level status (`NORMAL`, `WARNING`, `EMERGENCY`, `BLOCKAGE`, `ANOMALY`)
   - Popup alerts, color/state changes, alarm ON/OFF
   - Persistent blinking critical safety banner
3. **Hardware Integration**
   - ESP32 sensor data push
   - Realtime backend scoring and frontend updates
   - Servo auto-stop after 60s persistent emergency
4. **Documentation + Demo**
   - Architecture, features, and workflow documented
   - Stepwise demo flow and reproducible test scenarios

## 8) Test All Required Scenarios

Run backend first, then:

```bash
python test_scenarios.py
```

This validates:
- Normal flow
- Warning
- Emergency
- Blockage
- Anomaly candidate
