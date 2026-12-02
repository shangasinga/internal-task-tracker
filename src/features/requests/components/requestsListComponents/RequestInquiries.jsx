import { writeBatch, serverTimestamp, collection, doc } from "firebase/firestore";
import { recordCommunication } from "../../../../lib/requestCollaboration";
import React, { useMemo, useRef, useState } from "react";
import { EnvelopeIcon } from "@heroicons/react/24/outline";
import { db } from "../../../../../firebaseConfig";
import { useAuth } from "../../../../hooks/AuthContext";
import { getIntakeDocRef } from "../../../../utils/requestUtils";
import { displayText } from "../../../../utils/displayText";
import {
  buildInquiryZapierPayload,
  buildInquiryEmailHtml,
  buildInquiryEmailPlain,
  getInquiryTemplates,
  applyInquiryTemplate,
} from "../../../../utils/inquiryEmailBuilder";
import { notifyInquiryZapier } from "../../../../lib/zapier";
import ModalShell from "../../../../components/shared/ModalShell";
import ModalFooter from "../../../../components/shared/ModalFooter";
import ModalAlert from "../../../../components/shared/ModalAlert";
import ModalFormSection from "../../../../components/shared/ModalFormSection";
import InquiryFormatToolbar, { InquiryEmailPreview } from "../../../../components/shared/InquiryFormatToolbar";
import ButtonSpinner from "../../../../components/shared/ButtonSpinner";

const TEMPLATES = getInquiryTemplates();

function RequestInquiries({ onClose, row, embedded = false, onSent }) {
  const requestor = displayText(row.requestor || row.requestedBy || row.requesterEmail);
  const systems = displayText(row.systems_involved || row.systemsInvolved || row.systems);
  const description = displayText(row.improvement_description || row.description);
  const [inquiriesData, setInquiriesData] = useState({
    inquirySubject: "",
    inquiryGreeting: "",
    inquiryMessage: "",
    inquiryClosing: "",
    inquiryReceivers: "",
    actionRequired: true,
  });
  const [showPreview, setShowPreview] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState("");
  const { currentUser } = useAuth();
  const messageRef = useRef(null);

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setInquiriesData((prev) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value,
    }));
    if (error) setError("");
  };

  const setMessage = (value) => {
    setInquiriesData((prev) => ({ ...prev, inquiryMessage: value }));
  };

  const applyTemplate = (templateId) => {
    const applied = applyInquiryTemplate(templateId, requestor);
    setInquiriesData((prev) => ({
      ...prev,
      inquiryGreeting: applied.greeting,
      inquiryMessage: applied.body,
      inquiryClosing: applied.closing,
      inquirySubject: prev.inquirySubject || applied.subjectSuggestion,
    }));
  };

  const previewPayload = useMemo(() => {
    try {
      const emailFields = {
        subject: inquiriesData.inquirySubject || "Inquiry preview",
        message: inquiriesData.inquiryMessage,
        greeting: inquiriesData.inquiryGreeting,
        closing: inquiriesData.inquiryClosing,
        sentBy: currentUser?.email || "",
        requestor,
        rowId: displayText(row.row_id || row.ticketNumber || row.id).slice(0, 24),
        systems,
        description,
        submittedDate: displayText(row.timestamp || row.createdAt || row.submittedAt),
        actionRequired: inquiriesData.actionRequired,
      };
      return {
        html: buildInquiryEmailHtml(emailFields),
        plain: buildInquiryEmailPlain(emailFields),
      };
    } catch {
      return { html: "", plain: "Preview unavailable." };
    }
  }, [inquiriesData, currentUser?.email, requestor, systems, description, row]);

  const sendDataToZapier = async (data) => {
    const result = await notifyInquiryZapier(data);
    if (!result.queued) {
      return {
        success: false,
        error: "Failed to queue the notification. Please try again or contact support.",
      };
    }
    return { success: true, data: result };
  };

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    if (!requestor) {
      setError("This request has no requester email, so the inquiry cannot be addressed.");
      return;
    }
    if (!inquiriesData.inquirySubject) {
      setError("A subject is required before the email can be sent.");
      return;
    }
    if (!inquiriesData.inquiryMessage?.trim()) {
      setError("Message content is required before sending.");
      return;
    }
    try {
      setIsLoading(true);
      setError("");

      const dataToSave = {
        ...inquiriesData,
        inquirySentDate: new Date().toISOString(),
        sentBy: currentUser?.email || "",
      };

      const zapierPayload = buildInquiryZapierPayload(dataToSave, row, currentUser);

      const requestRef = getIntakeDocRef(db, row);
      const batch = writeBatch(db);
      batch.set(
        requestRef,
        {
          inquiries: {
            ...dataToSave,
            inquiryMessageHtml: zapierPayload.inquiryMessageHtml,
            inquiryMessagePlain: zapierPayload.inquiryMessagePlain,
          },
        },
        { merge: true }
      );

      const activityRef = doc(collection(requestRef, "activity"));
      batch.set(activityRef, {
        type: "inquiry",
        subject: inquiriesData.inquirySubject,
        user: currentUser?.email || "",
        timestamp: serverTimestamp(),
      });

      await batch.commit();

      const sentToZapier = await sendDataToZapier(zapierPayload);

      try {
        const cc = String(inquiriesData.inquiryReceivers || "")
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean);
        await recordCommunication({
          row,
          communication: {
            kind: "follow_up",
            to: requestor ? [requestor] : [],
            cc,
            subject: inquiriesData.inquirySubject,
            textBody: zapierPayload.inquiryMessagePlain || inquiriesData.inquiryMessage,
            status: sentToZapier.success ? "sent" : "failed",
            errorMessage: sentToZapier.success ? "" : sentToZapier.error || "",
            createdBy: currentUser?.email || "",
          },
        });
      } catch (commErr) {
        console.warn("Communication history skipped:", commErr.message);
      }

      if (!sentToZapier.success) setError(sentToZapier.error);

      setIsSuccess(true);
      onSent?.();
      if (!embedded) {
        setTimeout(() => {
          setIsSuccess(false);
          onClose?.();
        }, 1200);
      }
    } catch (err) {
      console.error("Error saving inquiry:", err);
      setError("Failed to send inquiry. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const taskLabel = displayText(row.row_id || row.ticketNumber || row.id).slice(0, 24);

  const formBody = (
    <>
      <ModalAlert type="error" message={error && !isSuccess ? error : null} />
      <ModalAlert type="success" message={isSuccess ? "Formatted inquiry sent successfully." : null} />

      <form id="inquiry-form" onSubmit={handleFormSubmit}>
        <ModalFormSection title="Email template" description="Start from a template, then edit the message below.">
          <div className="flex flex-wrap gap-2">
            {TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50 transition-colors"
                onClick={() => applyTemplate(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
        </ModalFormSection>

        <ModalFormSection title="Request context">
          <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2 text-sm">
            <p>
              <span className="text-slate-500">Requestor:</span>{" "}
              <strong>{requestor || "—"}</strong>
            </p>
            <p>
              <span className="text-slate-500">Systems:</span>{" "}
              {systems || "—"}
            </p>
            <p className="text-slate-700 whitespace-pre-wrap break-words leading-relaxed max-h-48 overflow-y-auto">
              {description || "—"}
            </p>
          </div>
        </ModalFormSection>

        <ModalFormSection title="Compose email">
          <div className="space-y-4">
            <div>
              <label className="section-label">Subject</label>
              <input
                type="text"
                name="inquirySubject"
                value={inquiriesData.inquirySubject}
                onChange={handleInputChange}
                className="form-input"
                placeholder="e.g. Additional information needed for your request"
                required
              />
            </div>
            <div>
              <label className="section-label">Greeting</label>
              <input
                type="text"
                name="inquiryGreeting"
                value={inquiriesData.inquiryGreeting}
                onChange={handleInputChange}
                className="form-input"
                placeholder={`Dear ${requestor ? requestor.split("@")[0] : "Requestor"},`}
              />
            </div>
            <div>
              <label className="section-label">Message body</label>
              <InquiryFormatToolbar textareaRef={messageRef} onChange={setMessage} />
              <textarea
                ref={messageRef}
                rows={8}
                name="inquiryMessage"
                value={inquiriesData.inquiryMessage}
                onChange={handleInputChange}
                className="form-input resize-y min-h-[160px] rounded-t-none border-t-0"
                placeholder={"Write your message here…\n\n- Use bullet lines starting with -\n- Use **double asterisks** for bold\n- Pick a template above to get started"}
                required
              />
            </div>
            <div>
              <label className="section-label">Closing / signature line</label>
              <textarea
                rows={2}
                name="inquiryClosing"
                value={inquiriesData.inquiryClosing}
                onChange={handleInputChange}
                className="form-input resize-y"
                placeholder="Kind regards,"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                name="actionRequired"
                checked={inquiriesData.actionRequired}
                onChange={handleInputChange}
                className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
              />
              Show &quot;Action required&quot; banner in email
            </label>
            <div>
              <label className="section-label">CC (comma-separated)</label>
              <input
                type="text"
                name="inquiryReceivers"
                value={inquiriesData.inquiryReceivers}
                onChange={handleInputChange}
                className="form-input"
                placeholder="colleague@company.com, manager@company.com"
              />
            </div>
          </div>
        </ModalFormSection>

        <ModalFormSection title="Preview">
          <button
            type="button"
            className="text-xs font-semibold text-amber-700 hover:text-amber-800 mb-3"
            onClick={() => setShowPreview((v) => !v)}
          >
            {showPreview ? "Hide preview" : "Show preview"}
          </button>
          {showPreview && (
            <InquiryEmailPreview html={previewPayload.html} plain={previewPayload.plain} />
          )}
        </ModalFormSection>
        {embedded && (
          <button type="submit" className="btn-primary w-full" disabled={isLoading || isSuccess}>
            {isLoading && <ButtonSpinner />}
            {isLoading ? "Sending…" : "Send formatted inquiry"}
          </button>
        )}
      </form>
    </>
  );

  if (embedded) {
    return <div className="space-y-4 pt-2 border-t border-slate-100">{formBody}</div>;
  }

  return (
    <ModalShell
      isOpen
      onClose={onClose}
      icon={EnvelopeIcon}
      context={taskLabel}
      title="Contact requestor"
      subtitle="Compose a formatted email. The message stays readable on a small screen."
      size="xl"
      footer={
        <ModalFooter
          onCancel={onClose}
          submitForm="inquiry-form"
          submitLabel="Send formatted inquiry"
          loading={isLoading}
          disabled={isSuccess}
        />
      }
    >
      {formBody}
    </ModalShell>
  );
}

export default RequestInquiries;
