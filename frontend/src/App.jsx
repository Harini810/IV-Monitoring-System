import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  CircleAlert,
  BellRing,
  BrainCircuit,
  Clock3,
  Droplets,
  Download,
  Gauge,
  OctagonX,
  PlayCircle,
  RefreshCw,
  ShieldAlert,
  Wifi,
  WifiOff,
} from "lucide-react";
import { Line } from "react-chartjs-2";
import {
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
} from "chart.js";
import MetricCard from "./components/MetricCard";
import ProgressBar from "./components/ProgressBar";
import AlertModal from "./components/AlertModal";

const API_BASE = "http://localhost:5000";
ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

function getStatusColor(status) {
  if (status === "NORMAL") return "green";
  if (status === "WARNING") return "orange";
  if (status === "ANOMALY") return "purple";
  return "red";
}

export default function App() {
  const [data, setData] = useState({
    iv_level: 100,
    drip_rate: 6,
    remaining_time: 16.7,
    status: "NORMAL",
    anomaly: false,
  });
  const [error, setError] = useState("");
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [showBlockageModal, setShowBlockageModal] = useState(false);
  const [showAnomalyModal, setShowAnomalyModal] = useState(false);
  const [emergencyAcknowledged, setEmergencyAcknowledged] = useState(false);
  const [blockageAcknowledged, setBlockageAcknowledged] = useState(false);
  const [anomalyAcknowledged, setAnomalyAcknowledged] = useState(false);
  const [alarmEnabled, setAlarmEnabled] = useState(false);
  const [lastUpdated, setLastUpdated] = useState("--:--:--");
  const [history, setHistory] = useState([]);
  const [scenarioMessage, setScenarioMessage] = useState("");
  const [scenarioChecklist, setScenarioChecklist] = useState({
    normal: false,
    warning: false,
    emergency: false,
    blockage: false,
    anomaly: false,
  });
  const audioRef = useRef(null);
  const emergencyAckRef = useRef(false);
  const blockageAckRef = useRef(false);
  const anomalyAckRef = useRef(false);

  useEffect(() => {
    emergencyAckRef.current = emergencyAcknowledged;
  }, [emergencyAcknowledged]);

  useEffect(() => {
    blockageAckRef.current = blockageAcknowledged;
  }, [blockageAcknowledged]);

  useEffect(() => {
    anomalyAckRef.current = anomalyAcknowledged;
  }, [anomalyAcknowledged]);

  useEffect(() => {
    const audio = new Audio(
      "data:audio/wav;base64,UklGRlQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSAAAAAA"
    );
    audio.loop = true;
    audioRef.current = audio;
  }, []);

  useEffect(() => {
    if (!alarmEnabled && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (alarmEnabled && audioRef.current) {
      audioRef.current.play().catch(() => {
        // Browser may block autoplay until user interacts.
      });
    }
  }, [alarmEnabled]);

  useEffect(() => {
    let active = true;

    const fetchPrediction = async () => {
      try {
        const response = await fetch(`${API_BASE}/predict`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });

        if (!response.ok) {
          throw new Error(`API error: ${response.status}`);
        }

        const payload = await response.json();
        if (!active) return;

        setData(payload);
        setError("");
        setLastUpdated(new Date().toLocaleTimeString());
        setHistory((prev) => {
          const next = [
            ...prev,
            {
              time: new Date().toLocaleTimeString(),
              iv_level: Number(payload.iv_level),
              drip_rate: Number(payload.drip_rate),
            },
          ];
          return next.slice(-20);
        });

        const isEmergency = payload.status === "EMERGENCY";
        const isBlocked = payload.status === "BLOCKAGE";
        const isAnomaly = Boolean(payload.anomaly) || payload.status === "ANOMALY";

        if (!isEmergency) {
          setEmergencyAcknowledged(false);
          setShowEmergencyModal(false);
        } else {
          setShowEmergencyModal(!emergencyAckRef.current);
        }

        if (!isBlocked) {
          setBlockageAcknowledged(false);
          setShowBlockageModal(false);
        } else {
          setShowBlockageModal(!blockageAckRef.current);
        }

        if (!isAnomaly) {
          setAnomalyAcknowledged(false);
          setShowAnomalyModal(false);
        } else {
          setShowAnomalyModal(!anomalyAckRef.current);
        }

        setAlarmEnabled(isEmergency || isBlocked || isAnomaly);
      } catch (err) {
        if (!active) return;
        setError("Unable to reach backend API. Check Flask server.");
      }
    };

    fetchPrediction();
    const intervalId = setInterval(fetchPrediction, 3000);

    return () => {
      active = false;
      clearInterval(intervalId);
    };
  }, []);

  const statusColor = useMemo(() => getStatusColor(data.status), [data.status]);
  const isCritical = data.status === "EMERGENCY" || data.status === "BLOCKAGE";
  const completedScenarios = useMemo(
    () => Object.values(scenarioChecklist).filter(Boolean).length,
    [scenarioChecklist]
  );
  const chartData = useMemo(
    () => ({
      labels: history.map((point) => point.time),
      datasets: [
        {
          label: "IV Level (ml)",
          data: history.map((point) => point.iv_level),
          borderColor: "#2d7bd8",
          backgroundColor: "rgba(45, 123, 216, 0.12)",
          tension: 0.35,
        },
        {
          label: "Drip Rate",
          data: history.map((point) => point.drip_rate),
          borderColor: "#18b873",
          backgroundColor: "rgba(24, 184, 115, 0.12)",
          tension: 0.35,
        },
      ],
    }),
    [history]
  );

  const runScenario = async (name, ivLevel, dripRate) => {
    try {
      setScenarioMessage(`Running scenario: ${name}`);
      const response = await fetch(`${API_BASE}/data`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ iv_level: ivLevel, drip_rate: dripRate }),
      });
      if (!response.ok) {
        throw new Error("Unable to post scenario data");
      }
      setScenarioMessage(`Scenario applied: ${name}`);
    } catch (err) {
      setScenarioMessage(`Failed to run scenario: ${name}`);
    }
  };

  const resetChecklist = () => {
    setScenarioChecklist({
      normal: false,
      warning: false,
      emergency: false,
      blockage: false,
      anomaly: false,
    });
    setScenarioMessage("Checklist reset. Ready for fresh demo run.");
  };

  const exportDemoReport = () => {
    const report = {
      generated_at: new Date().toISOString(),
      current_state: {
        iv_level: data.iv_level,
        drip_rate: data.drip_rate,
        remaining_time: data.remaining_time,
        status: data.status,
        anomaly: data.anomaly,
      },
      checklist: scenarioChecklist,
      completed_count: completedScenarios,
      total_count: 5,
    };

    const blob = new Blob([JSON.stringify(report, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `iv-demo-report-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setScenarioMessage("Demo report exported.");
  };

  useEffect(() => {
    setScenarioChecklist((prev) => ({
      normal: prev.normal || data.status === "NORMAL",
      warning: prev.warning || data.status === "WARNING",
      emergency: prev.emergency || data.status === "EMERGENCY",
      blockage: prev.blockage || data.status === "BLOCKAGE",
      anomaly: prev.anomaly || Boolean(data.anomaly) || data.status === "ANOMALY",
    }));
  }, [data.status, data.anomaly]);

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <div>
          <h1 className="title-with-icon">
            <Activity className="heartbeat-icon" size={24} />
            <span>IV Drip Monitoring System</span>
          </h1>
          <p className="subtitle">Realtime infusion analytics and alerts</p>
        </div>
        <div className="header-right">
          <div className="live-indicator">
            <span className="live-dot" />
            <span>Live</span>
          </div>
          <span className={`status-pill ${statusColor}`}>{data.status}</span>
        </div>
      </header>

      <section className="meta-bar card">
        <span className="meta-item">
          <Clock3 size={14} />
          Last Updated: {lastUpdated}
        </span>
        <span className="meta-item">
          <RefreshCw size={14} className="spin-slow" />
          Refresh Interval: 3s
        </span>
        <span className="meta-item">
          {error ? <WifiOff size={14} /> : <Wifi size={14} />}
          API: {error ? "Disconnected" : "Connected"}
        </span>
        <span className="meta-item">
          <BrainCircuit size={14} />
          Anomaly: {data.anomaly ? "Detected" : "None"}
        </span>
      </section>

      <section className="card legend-card">
        <p className="card-title">Status Legend</p>
        <div className="legend-items">
          <span className="legend-pill green">Normal</span>
          <span className="legend-pill orange">Warning</span>
          <span className="legend-pill red">Emergency</span>
          <span className="legend-pill red">Blockage</span>
          <span className="legend-pill purple">Anomaly</span>
        </div>
      </section>

      <section className="card demo-card">
        <p className="card-title title-with-icon">
          <PlayCircle size={16} className="metric-icon" />
          <span>Demo Scenarios (One-Click)</span>
        </p>
        <div className="demo-buttons">
          <button onClick={() => runScenario("Normal", 90, 6)}>Normal</button>
          <button onClick={() => runScenario("Warning", 45, 5)}>Warning</button>
          <button onClick={() => runScenario("Emergency", 12, 3)}>Emergency</button>
          <button onClick={() => runScenario("Blockage", 20, 0)}>Blockage</button>
          <button onClick={() => runScenario("Anomaly", 98, 1.2)}>Anomaly</button>
          <button className="reset-btn" onClick={resetChecklist}>
            Reset Checklist
          </button>
          <button className="export-btn" onClick={exportDemoReport}>
            <Download size={14} />
            <span>Export Demo Report</span>
          </button>
        </div>
        {scenarioMessage ? <p className="scenario-message">{scenarioMessage}</p> : null}
      </section>

      <section className="card checklist-card">
        <p className="card-title title-with-icon">
          <CheckCircle2 size={16} className="metric-icon" />
          <span>Scenario Result Checklist</span>
        </p>
        <p className="checklist-progress">Completed {completedScenarios}/5 scenarios</p>
        <div className="checklist-items">
          <p className={scenarioChecklist.normal ? "done" : ""}>
            {scenarioChecklist.normal ? "✅" : "⬜"} Normal
          </p>
          <p className={scenarioChecklist.warning ? "done" : ""}>
            {scenarioChecklist.warning ? "✅" : "⬜"} Low IV / Warning
          </p>
          <p className={scenarioChecklist.emergency ? "done" : ""}>
            {scenarioChecklist.emergency ? "✅" : "⬜"} Very low / Emergency
          </p>
          <p className={scenarioChecklist.blockage ? "done" : ""}>
            {scenarioChecklist.blockage ? "✅" : "⬜"} Drip stopped / Blockage
          </p>
          <p className={scenarioChecklist.anomaly ? "done" : ""}>
            {scenarioChecklist.anomaly ? "✅" : "⬜"} Abnormal / Anomaly
          </p>
        </div>
      </section>

      <section className="metrics-grid">
        <MetricCard
          title="IV Level"
          value={data.iv_level.toFixed(1)}
          unit="ml"
          icon={Droplets}
        />
        <MetricCard
          title="Drip Rate"
          value={data.drip_rate.toFixed(1)}
          unit="drops/min"
          icon={Gauge}
        />
        <MetricCard
          title="Remaining Time"
          value={data.remaining_time.toFixed(2)}
          unit="min"
          color={statusColor}
          icon={Clock3}
        />
        <MetricCard
          title="Alarm State"
          value={alarmEnabled ? "ACTIVE" : "OFF"}
          color={alarmEnabled ? "red" : "green"}
          pulse={alarmEnabled}
          icon={alarmEnabled ? ShieldAlert : BellRing}
        />
      </section>

      <ProgressBar percentage={data.iv_level} />
      <section className="card chart-card">
        <p className="card-title title-with-icon">
          <Activity size={16} className="metric-icon" />
          <span>Realtime Trend (IV Level & Drip Rate)</span>
        </p>
        <Line data={chartData} />
      </section>

      {isCritical ? (
        <div className="critical-banner blink-alert">
          <ShieldAlert size={16} />
          <span>
            Critical Safety State: {data.status}. Immediate intervention required.
          </span>
        </div>
      ) : null}

      {data.status === "WARNING" ? (
        <div className="warning-banner">
          <AlertTriangle size={16} />
          <span>Warning: remaining infusion time is between 5 and 10 minutes.</span>
        </div>
      ) : null}

      {data.anomaly ? (
        <div className="anomaly-banner">
          <BrainCircuit size={16} />
          <span>Abnormal Flow Detected!</span>
        </div>
      ) : null}

      {error ? (
        <div className="error-banner">
          <CircleAlert size={16} />
          <span>{error}</span>
        </div>
      ) : null}

      <AlertModal
        isOpen={showEmergencyModal}
        title="Emergency Alert"
        message="Emergency Alert - Call nurse immediately!"
        icon={ShieldAlert}
        onClose={() => {
          setShowEmergencyModal(false);
          setEmergencyAcknowledged(true);
        }}
      />

      <AlertModal
        isOpen={showBlockageModal}
        title="Drip Blockage"
        message="DRIP BLOCKAGE - Check IV line!"
        icon={OctagonX}
        onClose={() => {
          setShowBlockageModal(false);
          setBlockageAcknowledged(true);
        }}
      />

      <AlertModal
        isOpen={showAnomalyModal}
        title="Smart Alert"
        message="Abnormal Flow Detected! Please inspect line and patient condition."
        icon={BrainCircuit}
        onClose={() => {
          setShowAnomalyModal(false);
          setAnomalyAcknowledged(true);
        }}
      />
    </div>
  );
}
