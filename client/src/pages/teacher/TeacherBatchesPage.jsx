import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckSquare } from 'lucide-react';
import { listMyTeacherBatches } from '../../api/batchesApi';
import { Alert, Badge, Button, Card, PageLoader } from '../../components/ui';
import { getApiErrorMessage } from '../../utils/errors';
import { formatShortDate, getTodayIstDateString, minutesToTime12 } from '../../utils/time';

export function TeacherBatchesPage() {
  const today = getTodayIstDateString();
  const [batches, setBatches] = useState([]);
  const [statusFilter, setStatusFilter] = useState('scheduled');
  const [fromDate, setFromDate] = useState(today);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    listMyTeacherBatches({
      status: statusFilter,
      from: fromDate || undefined,
    })
      .then((rows) => {
        if (active) setBatches(rows);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Failed to load your batches.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [statusFilter, fromDate]);

  if (loading) return <PageLoader message="Loading your assigned batches…" />;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>My Assigned Batches</h1>
          <p>View your scheduled classes, instruments, rooms, and assigned students.</p>
        </div>
        <Badge tone="neutral">{batches.length} batch(es)</Badge>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <Card>
        <div className="toolbar">
          <div className="toolbar-filters">
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontSize: 'var(--text-sm)' }}>
              <span className="text-secondary">From</span>
              <input
                type="date"
                className="input"
                style={{ width: 'auto' }}
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </label>

            <select
              className="select"
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="scheduled">Scheduled only</option>
              <option value="cancelled">Cancelled only</option>
              <option value="all">All statuses</option>
            </select>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date &amp; Time (IST)</th>
                <th>Instrument</th>
                <th>Room</th>
                <th>Students</th>
                <th>Status</th>
                <th>Attendance</th>
              </tr>
            </thead>
            <tbody>
              {batches.length === 0 ? (
                <tr>
                  <td colSpan={6} className="table-empty">
                    No batches assigned for the selected filter.
                  </td>
                </tr>
              ) : (
                batches.map((batch) => (
                  <tr key={batch._id}>
                    <td>
                      <strong>{formatShortDate(batch.date)}</strong>
                      <div className="detail-row-sub">
                        {minutesToTime12(batch.startMinutes)} – {minutesToTime12(batch.endMinutes)}
                      </div>
                    </td>
                    <td>{batch.instrument?.name || '—'}</td>
                    <td>
                      <span className="mono">{batch.room?.code}</span>
                      <div className="detail-row-sub">{batch.room?.name}</div>
                    </td>
                    <td>
                      {(batch.students || []).map((s) => s.name).join(', ') || '—'}
                      <div className="detail-row-sub">{batch.students?.length || 0} / 2</div>
                    </td>
                    <td>
                      <Badge tone={batch.status === 'scheduled' ? 'success' : 'danger'}>
                        {batch.status === 'scheduled' ? 'Scheduled' : 'Cancelled'}
                      </Badge>
                    </td>
                    <td>
                      <Link to={`/teacher/attendance?batchId=${batch._id}`}>
                        <Button variant="secondary" size="sm">
                          <CheckSquare size={13} />
                          <span>{batch.status === 'cancelled' ? 'View' : 'Mark'}</span>
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

