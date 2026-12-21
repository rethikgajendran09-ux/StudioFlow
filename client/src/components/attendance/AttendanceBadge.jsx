import { Badge } from '../ui';

const STATUS_META = {
  present: { label: 'Present', tone: 'success' },
  absent: { label: 'Absent', tone: 'danger' },
  late: { label: 'Late', tone: 'warning' },
};

export function AttendanceBadge({ status }) {
  const meta = STATUS_META[status];
  if (!meta) return <Badge tone="neutral">Unmarked</Badge>;
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

