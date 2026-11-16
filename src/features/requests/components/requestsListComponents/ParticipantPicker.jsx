import { XMarkIcon } from '@heroicons/react/24/outline';
import { MAX_PARTICIPANTS } from '../../../../lib/participants';

/**
 * Chip-style multi-select for request participants.
 * Presentation only: options arrive pre-filtered (eligible, not owner, not selected);
 * validation lives in lib/participants.js and the save handler.
 */
export default function ParticipantPicker({
  value = [],
  options = [],
  onAdd,
  onRemove,
  disabled = false,
  saving = false,
}) {
  const full = value.length >= MAX_PARTICIPANTS;
  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((email) => {
            const label =
              options.find((opt) => opt.value === email)?.label ||
              String(email).split('@')[0];
            return (
              <span
                key={email}
                className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-xs font-medium text-sky-800 ring-1 ring-sky-200"
              >
                {label}
                {!disabled && !saving && (
                  <button
                    type="button"
                    aria-label={`Remove ${email}`}
                    onClick={() => onRemove?.(email)}
                    className="rounded-full p-0.5 text-sky-500 hover:bg-sky-100 hover:text-sky-700"
                  >
                    <XMarkIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </span>
            );
          })}
        </div>
      )}
      <select
        value=""
        onChange={(e) => {
          const email = e.target.value;
          if (email) onAdd?.(email);
          e.target.value = '';
        }}
        className="form-input"
        disabled={disabled || saving || full || options.length === 0}
      >
        <option value="">
          {full
            ? `Maximum of ${MAX_PARTICIPANTS} reached`
            : options.length === 0
              ? 'No eligible members left'
              : 'Add a participant…'}
        </option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}
