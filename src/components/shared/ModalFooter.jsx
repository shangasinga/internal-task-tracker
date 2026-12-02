import ButtonSpinner from './ButtonSpinner';

export default function ModalFooter({
  onCancel,
  cancelLabel = 'Cancel',
  onSubmit,
  submitLabel = 'Save',
  submitForm,
  loading = false,
  disabled = false,
  variant = 'primary',
  children,
}) {
  const submitClass =
    variant === 'danger'
      ? 'btn-danger'
      : variant === 'warning'
        ? 'btn-primary'
        : variant === 'ghost'
          ? 'btn-secondary'
          : 'btn-primary';

  const loadingLabel =
    variant === 'danger' || variant === 'warning' ? 'Working…' : 'Saving…';

  return (
    <div className="modal-footer">
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
      <div className="flex items-center gap-2 ml-auto">
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </button>
        )}
        {(onSubmit || submitForm) && (
          <button
            type={submitForm ? 'submit' : 'button'}
            form={submitForm}
            className={submitClass}
            onClick={submitForm ? undefined : onSubmit}
            disabled={loading || disabled}
            aria-busy={loading}
          >
            {loading && <ButtonSpinner />}
            {loading ? loadingLabel : submitLabel}
          </button>
        )}
      </div>
    </div>
  );
}
