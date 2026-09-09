export default function ModalFormSection({ title, description, children }) {
  return (
    <section className="modal-form-section">
      {(title || description) && (
        <div className="modal-form-section-header">
          {title && <h3 className="modal-form-section-title">{title}</h3>}
          {description && <p className="modal-form-section-desc">{description}</p>}
        </div>
      )}
      {children}
    </section>
  );
}
