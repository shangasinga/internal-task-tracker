import React from "react";
import { LinkIcon } from "@heroicons/react/24/outline";
import ModalShell from "../../../../components/shared/ModalShell";
import ModalFooter from "../../../../components/shared/ModalFooter";

function LinkRequestToAnotherRequest({ onClose, row }) {
  const taskLabel = row?.row_id || row?.rowId || row?.id?.slice(0, 8);

  return (
    <ModalShell
      isOpen
      onClose={onClose}
      icon={LinkIcon}
      context={taskLabel}
      title="Link to existing task"
      subtitle="Merge duplicate intake into an existing task. Full linking is coming in a future release."
      size="md"
      footer={<ModalFooter onCancel={onClose} cancelLabel="Close" />}
    >
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        This workflow is not wired yet. Use search (⌘K) to find the related task manually, or
        convert the primary item to a project and attach notes there.
      </div>

      <div className="mt-5 space-y-4">
        <div>
          <label className="section-label">Incoming task</label>
          <p className="text-sm text-slate-800 font-medium mt-1">
            {row?.improvement_description || row?.description || "—"}
          </p>
        </div>
        <div>
          <label className="section-label">Link to existing ID</label>
          <select className="form-input opacity-60 cursor-not-allowed" disabled>
            <option value="">Search — coming soon</option>
          </select>
        </div>
      </div>
    </ModalShell>
  );
}

export default LinkRequestToAnotherRequest;
