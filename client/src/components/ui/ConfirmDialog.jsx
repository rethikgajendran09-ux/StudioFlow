import { Modal } from './Modal';
import { Button } from './Button';
import { Alert } from './Alert';
import { Spinner } from './Spinner';

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'danger',
  loading = false,
  error = '',
  onConfirm,
  onCancel,
}) {
  return (
    <Modal
      open={open}
      onClose={loading ? undefined : onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? (
              <>
                <Spinner size="sm" light label="Processing" />
                <span>Working…</span>
              </>
            ) : (
              confirmLabel
            )}
          </Button>
        </>
      }
    >
      <div className="stack-md">
        {error && <Alert tone="error">{error}</Alert>}
        <p className="text-secondary" style={{ fontSize: 'var(--text-sm)' }}>
          {message}
        </p>
      </div>
    </Modal>
  );
}

