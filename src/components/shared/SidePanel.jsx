import { XMarkIcon } from '@heroicons/react/24/outline';
import Portal from './Portal';

export default function SidePanel({
  isOpen,
  onClose,
  title,
  subtitle,
  context,
  icon: Icon,
  children,
  footer,
  width = 'max-w-[28rem] sm:max-w-[32rem]',
}) {
  if (!isOpen) return null;

  return (
    <Portal>
      <div className="side-panel-root" role="dialog" aria-modal="true">
        <button type="button" className="side-panel-overlay" onClick={onClose} aria-label="Close panel" />
        <aside className={`side-panel ${width}`}>
          <header className="side-panel-header">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              {Icon && (
                <div className="modal-header-icon shrink-0">
                  <Icon className="h-5 w-5" />
                </div>
              )}
              <div className="min-w-0">
                {context && <p className="modal-context">{context}</p>}
                {title && <h2 className="modal-title break-words">{title}</h2>}
                {subtitle && <p className="modal-subtitle">{subtitle}</p>}
              </div>
            </div>
            <button type="button" onClick={onClose} className="modal-close shrink-0" aria-label="Close">
              <XMarkIcon className="h-5 w-5" />
            </button>
          </header>
          <div className="side-panel-body">{children}</div>
          {footer && <footer className="side-panel-footer">{footer}</footer>}
        </aside>
      </div>
    </Portal>
  );
}
