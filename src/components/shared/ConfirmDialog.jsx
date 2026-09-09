import React from "react";
import { ExclamationTriangleIcon } from "@heroicons/react/24/outline";
import ModalShell from "./ModalShell";
import ModalFooter from "./ModalFooter";

function ConfirmDialog({
  isOpen,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  onConfirm,
  onCancel,
  variant = "danger",
  loading = false,
}) {
  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onCancel}
      icon={ExclamationTriangleIcon}
      title={title}
      subtitle={message}
      size="sm"
      footer={
        <ModalFooter
          onCancel={onCancel}
          cancelLabel={cancelLabel}
          onSubmit={onConfirm}
          submitLabel={confirmLabel}
          variant={variant}
          loading={loading}
        />
      }
    />
  );
}

export default ConfirmDialog;
