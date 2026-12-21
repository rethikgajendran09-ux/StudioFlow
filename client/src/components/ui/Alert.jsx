import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';

const ICONS = {
  error: AlertCircle,
  warning: TriangleAlert,
  info: Info,
  success: CheckCircle2,
};

export function Alert({ tone = 'info', children, className = '' }) {
  const Icon = ICONS[tone] || Info;
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`alert alert-${tone} ${className}`.trim()}>
      <Icon size={16} className="alert-icon" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

