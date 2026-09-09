import React, { useEffect, useState } from "react";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { useAuth } from "../../../../hooks/AuthContext";
import { writeBatch, serverTimestamp, collection, doc } from "firebase/firestore";
import { db } from "../../../../../firebaseConfig";
import {
  canonicalRequestFields,
  getRequestStatus,
  getRequestPriority,
  getIntakeDocRef,
} from "../../../../utils/requestUtils";
import {
  bumpAppMetrics,
  requestStatusDeltas,
  priorityDeltas,
  bumpUserMetrics,
} from "../../../../lib/firestore/metrics";
import { normalizeTaskStatus } from "../../../../constants/taskConstants";
import { PRIORITIES } from "../../../../constants/catalog";
import ModalShell from "../../../../components/shared/ModalShell";
import ModalFooter from "../../../../components/shared/ModalFooter";
import ModalAlert from "../../../../components/shared/ModalAlert";
import ModalFormSection from "../../../../components/shared/ModalFormSection";
import WorkflowStatusPicker from "../../../../components/shared/WorkflowStatusPicker";
import SegmentedTabs from "../../../../components/shared/SegmentedTabs";

function UpdateRequestStatus({ onClose, row, onSuccess }) {
  const [closureData, setClosureData] = useState({
    estimated_closure_date: "",
    estimated_closure_days: "",
    request_status: normalizeTaskStatus(row?.status || row?.request_status || "new"),
    request_priority: (row?.priority || row?.request_priority || "medium").toString().toLowerCase(),
    triageSize: row?.triageSize || "",
    observation: "",
  });
  const [error, setError] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { currentUser } = useAuth();

  // Updating estimated closure date based on inputted days
  useEffect(() => {
    if (closureData.estimated_closure_days > 0) {
      const today = new Date();
      const closureDate = new Date(today);
      closureDate.setDate(
        today.getDate() + parseInt(closureData.estimated_closure_days)
      );

      const formattedDate = closureDate.toISOString().split("T")[0];
      setClosureData((prev) => ({
        ...prev,
        estimated_closure_date: formattedDate,
      }));
    }
  }, [closureData.estimated_closure_days]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setClosureData((prev) => ({
      ...prev,
      [name]: value,
    }));
    if (error) {
      setError("");
    }
  };
  
  const sendDataToZapier = async (data) => {
    try {
      const payload = JSON.stringify(data);
      const options = {
        method: "POST",
        body: payload,
      };

      const response = await fetch(
        import.meta.env.VITE_SELF_CLOSUREDATE_HOOKS,
        options
      );
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const responseData = await response.json();
      return { success: true, data: responseData };
    } catch (error) {
      console.error("Error sending data to Zapier", error);
      return {
        success: false,
        error:
          "Failed to send notification. Please try again or contact support.",
      };
    }
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setIsSuccess(false);

    if (
      !closureData.estimated_closure_days ||
      closureData.estimated_closure_days < 1
    ) {
      setError("Estimated completion days is required (1-90 days)");
      return;
    }

    if (!closureData.estimated_closure_date) {
      setError("Estimated closure date is required");
      return;
    }

    if (!closureData.request_status) {
      setError("Request status is required");
      return;
    }

    if (!closureData.request_priority) {
      setError("Request priority is required");
      return;
    }

    if (
      (closureData.request_status === "done" ||
        closureData.request_status === "cancelled") &&
      !closureData.observation?.trim()
    ) {
      setError("Add a short observation when marking Done or Cancelled");
      return;
    }

    try {
      setIsLoading(true);
      const requestRef = getIntakeDocRef(db, row);
      const prevStatus = getRequestStatus(row);
      const prevPriority = getRequestPriority(row);
      const newStatus = closureData.request_status;
      const newPriority = closureData.request_priority;

      const batch = writeBatch(db);
      batch.set(
        requestRef,
        canonicalRequestFields({
          ...closureData,
          status: newStatus,
          priority: newPriority,
          submission_date: new Date(),
          completion_schedule_set_by: currentUser?.email || "",
          updated_at: serverTimestamp(),
          updated_by: currentUser?.email || "",
        }),
        { merge: true }
      );

      const activityRef = doc(collection(requestRef, 'activity'));
      batch.set(activityRef, {
        type: 'status_update',
        fromStatus: prevStatus,
        toStatus: newStatus,
        fromPriority: prevPriority,
        toPriority: newPriority,
        user: currentUser?.email || '',
        timestamp: serverTimestamp(),
      });

      const metricDeltas = {
        ...requestStatusDeltas(prevStatus, newStatus),
        ...priorityDeltas(prevPriority, newPriority),
      };
      bumpAppMetrics(batch, metricDeltas);

      if (row.assigned_to) {
        if (newStatus === 'done' && prevStatus !== 'done' && prevStatus !== 'Done') {
          bumpUserMetrics(batch, row.assigned_to, { completed: 1 });
        }
        if (
          (newStatus === 'in_progress' || newStatus === 'In progress') &&
          prevStatus !== 'in_progress' &&
          prevStatus !== 'In progress' &&
          prevStatus !== 'WIP'
        ) {
          bumpUserMetrics(batch, row.assigned_to, { inProgress: 1 });
        }
      }

      await batch.commit();
      // await updateRequestStatus(closureData);
      // Sending data to Zapier for notification purpose
      const sentToZapier = await sendDataToZapier({
        ...closureData,
        submission_date: new Date(),
        completion_schedule_set_by: currentUser?.email || "",
        row_id: row.row_id,
        departments: row.departments,
        improvement_description: row.improvement_description,
        systems_involved: row.systems_involved,
        requestor: row.requestor,
        timestamp: row.timestamp,
      });

      if (!sentToZapier.success) {
        setError(sentToZapier.error);
      }
      setIsSuccess(true);
      onSuccess?.();
      setTimeout(() => onClose(), 1200);
    } catch (err) {
      setError(err.message || "Failed to set request completion time");
    } finally {
      setIsLoading(false);
    }
  };

  const taskLabel = row.row_id || row.id?.slice(0, 8);
  const currentStatus = normalizeTaskStatus(row?.status || row?.request_status || "new");
  const priorityTabs = PRIORITIES.map((p) => ({ id: p.value, label: p.label }));

  return (
    <ModalShell
      isOpen
      onClose={onClose}
      icon={ArrowPathIcon}
      context={taskLabel}
      title="Advance workflow"
      subtitle="Move the task through your pipeline, set a target date, and capture context for the team."
      size="md"
      footer={
        <ModalFooter
          onCancel={onClose}
          submitForm="update-status-form"
          submitLabel="Apply changes"
          loading={isLoading}
          disabled={isSuccess}
        />
      }
    >
      <ModalAlert type="error" message={error && !isSuccess ? error : null} />
      <ModalAlert type="success" message={isSuccess ? "Status updated and notifications sent." : null} />

      <form id="update-status-form" onSubmit={handleFormSubmit} className="space-y-1">
        <ModalFormSection
          title="Status"
          description="Select the next stage in the workflow."
        >
          <WorkflowStatusPicker
            value={closureData.request_status}
            currentValue={currentStatus}
            onChange={(value) =>
              setClosureData((prev) => ({ ...prev, request_status: value }))
            }
          />
        </ModalFormSection>

        <ModalFormSection title="Priority">
          <SegmentedTabs
            tabs={priorityTabs}
            active={closureData.request_priority}
            onChange={(id) =>
              setClosureData((prev) => ({ ...prev, request_priority: id }))
            }
          />
        </ModalFormSection>

        <ModalFormSection
          title="Schedule"
          description="Estimated completion drives SLA tracking and requestor updates."
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="section-label">Completion days (1–90)</label>
              <input
                type="number"
                name="estimated_closure_days"
                value={closureData.estimated_closure_days}
                min={1}
                max={90}
                onInput={(e) => {
                  if (e.target.value > 90) e.target.value = 90;
                  if (e.target.value < 1 && e.target.value !== "") e.target.value = 1;
                }}
                onChange={handleInputChange}
                className="form-input"
                placeholder="e.g. 14"
                required
              />
            </div>
            <div>
              <label className="section-label">Target date</label>
              <input
                type="date"
                name="estimated_closure_date"
                value={closureData.estimated_closure_date}
                readOnly
                className="form-input bg-slate-50 cursor-not-allowed"
              />
            </div>
          </div>
        </ModalFormSection>

        <ModalFormSection title="Triage & notes">
          <div className="space-y-4">
            <div>
              <label className="section-label">Triage size</label>
              <select
                name="triageSize"
                value={closureData.triageSize}
                onChange={handleInputChange}
                className="form-input"
              >
                <option value="">Not set</option>
                <option value="small">Small — handle in queue</option>
                <option value="medium">Medium — may need project</option>
                <option value="large">Large — promote to project</option>
              </select>
            </div>
            <div>
              <label className="section-label">
                Observation
                {(closureData.request_status === "done" ||
                  closureData.request_status === "cancelled") && (
                  <span className="text-red-500 ml-1">*</span>
                )}
              </label>
              <textarea
                rows={4}
                name="observation"
                value={closureData.observation}
                onChange={handleInputChange}
                className="form-input resize-y min-h-[96px]"
                placeholder="Context for the team or requestor — required when closing."
              />
            </div>
          </div>
        </ModalFormSection>
      </form>
    </ModalShell>
  );
}

export default UpdateRequestStatus;
