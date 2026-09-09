import { TASK_STATUSES } from '../../constants/catalog';

/**
 * Pipeline-style status picker — feels like workflow, not a plain select.
 */
export default function WorkflowStatusPicker({ value, onChange, currentValue }) {
  return (
    <div className="workflow-status-grid" role="listbox" aria-label="Task status">
      {TASK_STATUSES.map((status) => {
        const selected = value === status.value;
        const isCurrent = currentValue === status.value;
        return (
          <button
            key={status.value}
            type="button"
            role="option"
            aria-selected={selected}
            onClick={() => onChange(status.value)}
            className={`workflow-pill ${selected ? 'workflow-pill-active' : ''} ${isCurrent && !selected ? 'workflow-pill-current' : ''}`}
          >
            {status.label}
            {isCurrent && <span className="workflow-pill-dot" aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}
