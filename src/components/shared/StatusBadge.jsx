// ============================================================
// src/components/shared/StatusBadge.jsx
// Reusable status pill — replaces inline statusClass usage
// ============================================================

import React from "react";
import { statusClass } from "../../utils/statusHelpers";

function StatusBadge({ status }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 text-xs font-semibold rounded-md ${statusClass(status)}`}>
      {status || 'Unknown'}
    </span>
  );
}

export default StatusBadge;
