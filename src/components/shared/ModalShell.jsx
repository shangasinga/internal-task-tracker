import { XMarkIcon } from '@heroicons/react/24/outline';
import Portal from './Portal';

export default function ModalShell({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  size = 'lg',
  icon: Icon,
  context,
}) {
  if (!isOpen) return null;

  const sizes = {
    sm: 'max-w-md',
    md: 'max-w-2xl',
    lg: 'max-w-4xl',
    xl: 'max-w-6xl',
  };

  return (
    <Portal>
      <div
        className="modal-overlay"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? 'modal-title' : undefined}
      >
        <div
          className={`modal-panel modal-panel-enter ${sizes[size] || sizes.lg}`}
          onClick={(e) => e.stopPropagation()}
        >
          {(title || onClose || Icon) && (
            <div className="modal-header">
              <div className="flex items-start gap-3 min-w-0">
                {Icon && (
                  <div className="modal-header-icon">
                    <Icon className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0">
                  {context && <p className="modal-context">{context}</p>}
                  {title && (
                    <h2 id="modal-title" className="modal-title">
                      {title}
                    </h2>
                  )}
                  {subtitle && <p className="modal-subtitle">{subtitle}</p>}
                </div>
              </div>
              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="modal-close"
                  aria-label="Close"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              )}
            </div>
          )}
          <div className="modal-body">{children}</div>
          {footer}
        </div>
      </div>
    </Portal>
  );
}
