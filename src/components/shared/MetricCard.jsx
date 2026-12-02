export default function MetricCard({ label, value, subtitle, icon: Icon, accent = 'sun', loading, onClick, selected = false }) {
  const accents = {
    sun: { bg: 'bg-amber-50', text: 'text-amber-700', value: 'text-slate-900', ring: 'from-amber-400/20' },
    green: { bg: 'bg-emerald-50', text: 'text-emerald-600', value: 'text-emerald-800', ring: 'from-emerald-400/15' },
    amber: { bg: 'bg-orange-50', text: 'text-orange-600', value: 'text-orange-800', ring: 'from-orange-400/15' },
    slate: { bg: 'bg-slate-100', text: 'text-slate-600', value: 'text-slate-800', ring: 'from-slate-400/10' },
    red: { bg: 'bg-red-50', text: 'text-red-600', value: 'text-red-700', ring: 'from-red-400/15' },
    blue: { bg: 'bg-sky-50', text: 'text-sky-600', value: 'text-sky-800', ring: 'from-sky-400/15' },
    indigo: { bg: 'bg-amber-50', text: 'text-amber-700', value: 'text-slate-900', ring: 'from-amber-400/20' },
  };
  const a = accents[accent] || accents.sun;
  const interactive = typeof onClick === 'function';
  const Tag = interactive ? 'button' : 'div';

  return (
    <Tag
      type={interactive ? 'button' : undefined}
      onClick={onClick}
      aria-pressed={interactive ? selected : undefined}
      className={`metric-card ${interactive ? 'metric-card-button' : `bg-gradient-to-br ${a.ring} to-transparent`} ${selected ? 'metric-card-selected' : ''}`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="metric-label">{label}</p>
        {Icon && (
          <div className={`metric-icon-wrap ${a.bg}`}>
            <Icon className={`w-5 h-5 ${a.text}`} />
          </div>
        )}
      </div>
      <div className="mt-3">
        {loading ? (
          <div className="h-8 w-16 bg-slate-100 animate-pulse rounded-lg" />
        ) : (
          <p className={`metric-value ${a.value}`}>{value}</p>
        )}
        {subtitle && <p className="metric-subtitle">{subtitle}</p>}
      </div>
    </Tag>
  );
}
