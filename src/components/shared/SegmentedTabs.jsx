export default function SegmentedTabs({ tabs, active, onChange }) {
  return (
    <div className="segmented-tabs">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className={`segmented-tab ${active === tab.id ? 'segmented-tab-active' : ''}`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}
