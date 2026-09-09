import React, { useState, useEffect } from "react";
import { UserPlusIcon } from "@heroicons/react/24/outline";
import { useAuth } from "../../../../hooks/AuthContext";
import { writeBatch, serverTimestamp, collection, doc } from "firebase/firestore";
import { db } from "../../../../../firebaseConfig";
import { bumpAppMetrics, bumpUserMetrics } from "../../../../lib/firestore/metrics";
import { useActiveUsers, usersToSelectOptions } from "../../../../hooks/useActiveUsers";
import { getIntakeDocRef } from "../../../../utils/requestUtils";
import ModalShell from "../../../../components/shared/ModalShell";
import ModalFooter from "../../../../components/shared/ModalFooter";
import ModalAlert from "../../../../components/shared/ModalAlert";
import ModalFormSection from "../../../../components/shared/ModalFormSection";
import SegmentedTabs from "../../../../components/shared/SegmentedTabs";

function RequestSelfAssignment({ onClose, row, onSuccess }) {
  const { currentUser } = useAuth();
  const { data: activeUsers = [] } = useActiveUsers();
  const teamOptions = usersToSelectOptions(activeUsers);
  const [mode, setMode] = useState("self");
  const [needsMentor, setNeedsMentor] = useState(false);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [assigneeData, setAssigneeData] = useState({
    assigned_by: currentUser?.email || "",
    assigned_date: new Date(),
    assignee_notes: "",
    assigned_to: currentUser?.email || "",
    supported_by: "",
  });

  useEffect(() => {
    if (mode === "self" && currentUser?.email) {
      setAssigneeData((prev) => ({
        ...prev,
        assigned_to: currentUser.email,
        assigned_by: currentUser.email,
        assigned_date: new Date(),
      }));
    } else if (mode === "other") {
      setAssigneeData((prev) => ({
        ...prev,
        assigned_by: currentUser?.email || "",
        assigned_to: "",
        assigned_date: new Date(),
      }));
    }
  }, [mode, currentUser]);

  const handleFormData = (e) => {
    const { name, value } = e.target;
    setAssigneeData((prev) => ({ ...prev, [name]: value }));
    if (error) setError("");
  };

  const sendDataToZapier = async (data) => {
    try {
      const response = await fetch(import.meta.env.VITE_SELF_ASSIGNMENT_HOOKS, {
        method: "POST",
        body: JSON.stringify(data),
      });
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      return { success: true, data: await response.json() };
    } catch (err) {
      console.error("Error sending data to Zapier", err);
      return {
        success: false,
        error: "Failed to send notification. Please try again or contact support.",
      };
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!assigneeData.assigned_to) {
      setError("Choose who should own this task.");
      return;
    }
    if (!assigneeData.assigned_by) {
      setError("Please wait a few seconds while we load your user details…");
      return;
    }

    try {
      setIsLoading(true);
      const requestRef = getIntakeDocRef(db, row);
      const batch = writeBatch(db);
      batch.set(
        requestRef,
        {
          ...assigneeData,
          assigned_date: assigneeData.assigned_date || serverTimestamp(),
          updated_at: serverTimestamp(),
        },
        { merge: true }
      );

      const activityRef = doc(collection(requestRef, "activity"));
      batch.set(activityRef, {
        type: "assignment",
        assigned_to: assigneeData.assigned_to,
        assigned_by: assigneeData.assigned_by,
        user: currentUser?.email || "",
        timestamp: serverTimestamp(),
      });

      bumpUserMetrics(batch, assigneeData.assigned_to, { totalAssigned: 1 });
      await batch.commit();

      const sentToZapier = await sendDataToZapier({
        ...assigneeData,
        row_id: row.row_id,
        departments: row.departments,
        improvement_description: row.improvement_description,
        systems_involved: row.systems_involved,
        requestor: row.requestor,
        timestamp: row.timestamp,
      });

      if (!sentToZapier.success) setError(sentToZapier.error);

      setIsSuccess(true);
      onSuccess?.();
      setTimeout(() => {
        setIsSuccess(false);
        onClose();
      }, 900);
    } catch (err) {
      console.error(err);
      setError("Something went wrong while assigning the task. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const taskLabel = row.row_id || row.id?.slice(0, 8);
  const titlePreview =
    row.title || row.improvement_description?.slice(0, 60) || "Intake task";

  return (
    <ModalShell
      isOpen
      onClose={onClose}
      icon={UserPlusIcon}
      context={taskLabel}
      title="Assign owner"
      subtitle={`Set who is responsible for “${titlePreview}”. Notifications go out via Zapier when configured.`}
      size="md"
      footer={
        <ModalFooter
          onCancel={onClose}
          submitForm="assign-task-form"
          submitLabel="Confirm assignment"
          loading={isLoading}
          disabled={isSuccess}
        />
      }
    >
      <ModalAlert type="error" message={error && !isSuccess ? error : null} />
      <ModalAlert
        type="success"
        message={isSuccess ? "Task assigned and notifications sent." : null}
      />

      <form id="assign-task-form" onSubmit={handleFormSubmit}>
        <ModalFormSection title="Owner">
          <SegmentedTabs
            tabs={[
              { id: "self", label: "Assign to me" },
              { id: "other", label: "Assign to teammate" },
            ]}
            active={mode}
            onChange={setMode}
          />
          {mode === "other" && (
            <div className="mt-3">
              <label className="section-label">Teammate</label>
              <select
                name="assigned_to"
                value={assigneeData.assigned_to}
                onChange={handleFormData}
                className="form-input"
                required
              >
                <option value="">Select assignee…</option>
                {teamOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}
          {mode === "self" && currentUser?.email && (
            <p className="text-sm text-slate-600 mt-2">
              Assigning to <strong>{currentUser.email}</strong>
            </p>
          )}
        </ModalFormSection>

        <ModalFormSection
          title="Support & notes"
          description="Optional — include a mentor or handoff notes for the assignee."
        >
          <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={needsMentor}
              onChange={(e) => {
                setNeedsMentor(e.target.checked);
                if (!e.target.checked) {
                  setAssigneeData((prev) => ({ ...prev, supported_by: "" }));
                }
              }}
              className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
            />
            Assignee needs mentoring / support
          </label>
          {needsMentor && (
            <div className="mt-3">
              <label className="section-label">Supported by</label>
              <select
                name="supported_by"
                value={assigneeData.supported_by}
                onChange={handleFormData}
                className="form-input"
              >
                <option value="">Select mentor…</option>
                {teamOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="mt-3">
            <label className="section-label">Handoff notes</label>
            <textarea
              rows={3}
              name="assignee_notes"
              value={assigneeData.assignee_notes}
              onChange={handleFormData}
              className="form-input resize-y min-h-[80px]"
              placeholder="Context, expectations, or links for the assignee…"
            />
          </div>
        </ModalFormSection>
      </form>
    </ModalShell>
  );
}

export default RequestSelfAssignment;
