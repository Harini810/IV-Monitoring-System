export default function MetricCard({
  title,
  value,
  unit,
  color = "neutral",
  pulse = false,
  icon: Icon,
}) {
  return (
    <div className={`card metric-card ${color} ${pulse ? "pulse-card" : ""}`}>
      <p className="card-title title-with-icon">
        {Icon ? <Icon className="metric-icon" size={16} /> : null}
        <span>{title}</span>
      </p>
      <p className="metric-value">
        {value}
        {unit ? <span className="metric-unit"> {unit}</span> : null}
      </p>
    </div>
  );
}
