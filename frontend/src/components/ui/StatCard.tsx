interface StatCardProps {
  label: string;
  value: string;
  hint?: string;
  tone?: "blue" | "green" | "orange" | "purple";
}

// ------------------------------------------------------------
// Stat card
// ------------------------------------------------------------
// Componente
export function StatCard({ label, value, hint, tone = "blue" }: StatCardProps) {
  return (
    <div className={`stat-card tone-${tone}`}>
      <span className="stat-card-label">{label}</span>
      <span className="stat-card-value">{value}</span>
      {hint && <span className="stat-card-hint">{hint}</span>}
    </div>
  );
}
