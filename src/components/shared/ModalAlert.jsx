import { CheckCircleIcon, ExclamationCircleIcon } from '@heroicons/react/24/outline';

export default function ModalAlert({ type = 'error', message }) {
  if (!message) return null;

  const isSuccess = type === 'success';
  return (
    <div className={isSuccess ? 'alert-success mb-4' : 'alert-error mb-4'} role="alert">
      {isSuccess ? (
        <CheckCircleIcon className="h-5 w-5 shrink-0" />
      ) : (
        <ExclamationCircleIcon className="h-5 w-5 shrink-0" />
      )}
      <span>{message}</span>
    </div>
  );
}
