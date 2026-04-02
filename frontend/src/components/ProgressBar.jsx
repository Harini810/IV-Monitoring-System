import { BatteryMedium, FlaskConical } from "lucide-react";

export default function ProgressBar({ percentage }) {
  const clamped = Math.max(0, Math.min(100, percentage));

  return (
    <div className="card progress-wrapper">
      <div className="progress-label-row">
        <p className="card-title title-with-icon">
          <FlaskConical size={15} className="metric-icon" />
          <span>IV Bag Level</span>
        </p>
        <p className="title-with-icon progress-percent">
          <BatteryMedium size={15} className="metric-icon" />
          <span>{clamped.toFixed(1)}%</span>
        </p>
      </div>
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}
