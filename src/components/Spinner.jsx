function Spinner() {
  return (
    <div className="flex flex-col items-center justify-center gap-4 h-screen bg-[var(--color-canvas)]">
      <div className="relative">
        <div className="h-12 w-12 rounded-full border-2 border-slate-200" />
        <div className="absolute inset-0 h-12 w-12 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
      </div>
      <p className="text-sm font-medium text-slate-500">Loading workspace…</p>
    </div>
  );
}

export default Spinner;
