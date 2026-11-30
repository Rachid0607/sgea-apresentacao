interface BadgeProps {
  children: string;
  tone?: "neutral" | "green" | "red" | "orange";
}

// ------------------------------------------------------------
// Badge
// ------------------------------------------------------------
// Componente
export function Badge({ children, tone = "neutral" }: BadgeProps) {
  return <span className={`badge tone-${tone}`}>{children}</span>;
}
