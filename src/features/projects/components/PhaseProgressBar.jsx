export default function PhaseProgressBar({ percent = 0, label, compact = false }) {
  const pct = Math.max(0, Math.min(100, Number(percent) || 0));
  return (
    <div className={compact ? '' : 'space-y-1.5'}>
      {(label || !compact) && (
        <div className="flex items-center justify-between gap-2">
          {label && <span className="text-xs font-medium text-slate-600 truncate">{label}</span>}
          <span className="text-xs font-bold tabular-nums text-slate-800">{pct}%</span>
        </div>
      )}
      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-400 transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
