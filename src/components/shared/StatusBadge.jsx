import React from 'react';
import { statusClass } from '../../utils/statusHelpers';
import { statusToDisplay } from '../../constants/taskConstants';

function StatusBadge({ status }) {
  const label = statusToDisplay(status);
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-xs font-semibold rounded-md ${statusClass(status)}`}
    >
      {label || 'Unknown'}
    </span>
  );
}

export default StatusBadge;
