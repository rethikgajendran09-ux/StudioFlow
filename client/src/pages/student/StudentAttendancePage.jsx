import { useEffect, useState } from 'react';
import {
  getMyStudentAttendanceSummary,
  listMyStudentAttendance,
} from '../../api/attendanceApi';
import { AttendanceBadge } from '../../components/attendance/AttendanceBadge';
import {
  Alert,
  Badge,
  Card,
  CardBody,
  CardHeader,
  Spinner,
} from '../../components/ui';
import { getApiErrorMessage } from '../../utils/errors';
import {
  formatShortDate,
  getCurrentMonthKeyIst,
  minutesToTime12,
} from '../../utils/time';

export function StudentAttendancePage() {
  const [monthKey, setMonthKey] = useState(getCurrentMonthKeyIst());
  const [statusFilter, setStatusFilter] = useState('all');
  const [summary, setSummary] = useState(null);
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      getMyStudentAttendanceSummary({ monthKey: monthKey || undefined }),
      listMyStudentAttendance({
        monthKey: monthKey || undefined,
        status: statusFilter,
      }),
    ])
      .then(([sumData, recRows]) => {
        if (!active) return;
        setSummary(sumData);
        setRecords(recRows);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Failed to load your attendance.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [monthKey, statusFilter]);

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>My Attendance &amp; Class Tracking</h1>
          <p>
            Track your monthly progress against the target of 8 regular classes per instrument.
          </p>
        </div>
        <div className="toolbar-filters" style={{ flex: 'none' }}>
          <input
            type="month"
            className="input"
            style={{ width: 'auto' }}
            aria-label="Select month"
            value={monthKey}
            onChange={(e) => {
              setLoading(true);
              setMonthKey(e.target.value);
            }}
          />
          <select
            className="select"
            aria-label="Filter attendance by status"
            value={statusFilter}
            onChange={(e) => {
              setLoading(true);
              setStatusFilter(e.target.value);
            }}
          >
            <option value="all">All statuses</option>
            <option value="present">Present</option>
            <option value="absent">Absent</option>
            <option value="late">Late</option>
          </select>
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '2.5rem' }}>
          <Spinner label="Loading attendance" />
        </div>
      ) : (
        <>
          <div className="tracking-grid">
            {!summary?.instruments?.length ? (
              <Card>
                <CardBody>
                  <p className="text-muted">
                    No classes scheduled or attendance recorded for {monthKey}.
                  </p>
                </CardBody>
              </Card>
            ) : (
              summary.instruments.map((item) => {
                const pct = Math.min(
                  100,
                  Math.round((item.completed / Math.max(1, item.monthlyTarget)) * 100)
                );
                return (
                  <div key={item.instrument._id} className="tracking-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h3>{item.instrument.name}</h3>
                      <Badge tone="accent">
                        {item.completed} / {item.monthlyTarget} target
                      </Badge>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="tracking-mini-stats">
                      <div className="tracking-mini">
                        <div className="tracking-mini-val">{item.totalScheduled}</div>
                        <div className="tracking-mini-lbl">Scheduled</div>
                      </div>
                      <div className="tracking-mini">
                        <div className="tracking-mini-val">{item.completed}</div>
                        <div className="tracking-mini-lbl">Completed</div>
                      </div>
                      <div className="tracking-mini">
                        <div className="tracking-mini-val">{item.remaining}</div>
                        <div className="tracking-mini-lbl">Remaining</div>
                      </div>
                      <div className="tracking-mini">
                        <div className="tracking-mini-val" style={{ color: 'var(--color-success)' }}>
                          {item.present}
                        </div>
                        <div className="tracking-mini-lbl">Present</div>
                      </div>
                      <div className="tracking-mini">
                        <div className="tracking-mini-val" style={{ color: 'var(--color-danger)' }}>
                          {item.absent}
                        </div>
                        <div className="tracking-mini-lbl">Absent</div>
                      </div>
                      <div className="tracking-mini">
                        <div className="tracking-mini-val" style={{ color: 'var(--color-warning)' }}>
                          {item.late}
                        </div>
                        <div className="tracking-mini-lbl">Late</div>
                      </div>
                    </div>

                    {item.batches?.length > 0 && (
                      <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: '0.65rem' }}>
                        <div className="kv-label" style={{ marginBottom: '0.35rem' }}>
                          Grouped by Batch ({item.batches.length})
                        </div>
                        <div className="tag-list">
                          {item.batches.map((b) => (
                            <Badge
                              key={b.batchId}
                              tone={
                                b.attendanceStatus === 'present'
                                  ? 'success'
                                  : b.attendanceStatus === 'absent'
                                    ? 'danger'
                                    : b.attendanceStatus === 'late'
                                      ? 'warning'
                                      : 'neutral'
                              }
                            >
                              {formatShortDate(b.classDate)}:{' '}
                              {b.attendanceStatus ? b.attendanceStatus : 'Pending'}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <Card>
            <CardHeader
              title="Attendance History"
              subtitle={`Records for ${monthKey}`}
              action={<Badge tone="neutral">{records.length} record(s)</Badge>}
            />
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date &amp; Time</th>
                    <th>Instrument</th>
                    <th>Teacher</th>
                    <th>Room</th>
                    <th>Status</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {records.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="table-empty">
                        No attendance records found for this filter.
                      </td>
                    </tr>
                  ) : (
                    records.map((rec) => (
                      <tr key={rec._id}>
                        <td>
                          <strong>{formatShortDate(rec.classDate)}</strong>
                          {rec.startMinutes !== null && (
                            <div className="detail-row-sub">
                              {minutesToTime12(rec.startMinutes)}
                            </div>
                          )}
                        </td>
                        <td>{rec.instrument?.name || '—'}</td>
                        <td>{rec.teacher?.name || '—'}</td>
                        <td className="mono">{rec.room?.code || '—'}</td>
                        <td>
                          <AttendanceBadge status={rec.status} />
                          {rec.batchStatus === 'cancelled' && (
                            <div className="detail-row-sub">Batch cancelled later</div>
                          )}
                        </td>
                        <td className="text-secondary">{rec.notes || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

