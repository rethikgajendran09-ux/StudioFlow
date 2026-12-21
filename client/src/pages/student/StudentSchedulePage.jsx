import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, List } from 'lucide-react';
import { listMyStudentBatches } from '../../api/batchesApi';
import { WeeklyCalendar } from '../../components/schedule/WeeklyCalendar';
import { Alert, Badge, Button, Card, Spinner } from '../../components/ui';
import { getApiErrorMessage } from '../../utils/errors';
import {
  addDaysToDateString,
  formatShortDate,
  getTodayIstDateString,
  getWeekDatesFrom,
  minutesToTime12,
} from '../../utils/time';

export function StudentSchedulePage() {
  const today = getTodayIstDateString();
  const [viewMode, setViewMode] = useState('weekly');
  const [anchorDate, setAnchorDate] = useState(today);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const weekDates = useMemo(() => getWeekDatesFrom(anchorDate), [anchorDate]);

  useEffect(() => {
    let active = true;
    const params =
      viewMode === 'weekly'
        ? { from: weekDates[0], to: weekDates[6], status: 'all' }
        : { from: today, status: 'all' };

    listMyStudentBatches(params)
      .then((rows) => {
        if (active) setBatches(rows);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Failed to load your class schedule.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [viewMode, weekDates, today]);

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>My Classes</h1>
          <p>Your upcoming 1-hour evening classes across all instruments (Asia/Kolkata).</p>
        </div>
        <Badge tone="success">
          {batches.filter((b) => b.status === 'scheduled').length} scheduled
        </Badge>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <Card>
        <div className="toolbar">
          <div className="tab-bar" role="tablist" aria-label="Class view">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'weekly'}
              className={`tab-btn ${viewMode === 'weekly' ? 'active' : ''}`}
              onClick={() => setViewMode('weekly')}
            >
              <CalendarDays size={14} />
              <span>Weekly</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'list'}
              className={`tab-btn ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => setViewMode('list')}
            >
              <List size={14} />
              <span>Upcoming List</span>
            </button>
          </div>

          {viewMode === 'weekly' && (
            <div className="date-nav">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setAnchorDate((d) => addDaysToDateString(d, -7))}
                aria-label="Previous week"
              >
                <ChevronLeft size={15} />
              </Button>
              <span className="date-nav-label">
                {formatShortDate(weekDates[0])} – {formatShortDate(weekDates[6])}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setAnchorDate((d) => addDaysToDateString(d, 7))}
                aria-label="Next week"
              >
                <ChevronRight size={15} />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setAnchorDate(today)}>
                This week
              </Button>
            </div>
          )}
        </div>

        {loading ? (
          <div style={{ padding: '2.5rem', display: 'flex', justifyContent: 'center' }}>
            <Spinner label="Loading classes" />
          </div>
        ) : viewMode === 'weekly' ? (
          <WeeklyCalendar
            weekDates={weekDates}
            batches={batches}
            renderMeta={(batch) => (
              <>
                <div className="event-meta">Teacher: {batch.teacher?.name || '—'}</div>
                <div className="event-meta">
                  {batch.room?.code} · {batch.room?.name}
                </div>
                <div className="event-meta">
                  {batch.studentCount > 1 ? 'Pair batch (2 students)' : 'Individual session'}
                </div>
              </>
            )}
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date &amp; Time (IST)</th>
                  <th>Instrument</th>
                  <th>Teacher</th>
                  <th>Room</th>
                  <th>Format</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {batches.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="table-empty">
                      No upcoming classes scheduled yet.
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
                        <strong>{batch.teacher?.name || '—'}</strong>
                        {batch.teacher?.specialization && (
                          <div className="detail-row-sub">{batch.teacher.specialization}</div>
                        )}
                      </td>
                      <td>
                        <span className="mono">{batch.room?.code}</span>
                        <div className="detail-row-sub">{batch.room?.name}</div>
                      </td>
                      <td>{batch.studentCount > 1 ? 'Pair batch (2)' : 'Solo (1)'}</td>
                      <td>
                        <Badge tone={batch.status === 'scheduled' ? 'success' : 'danger'}>
                          {batch.status === 'scheduled' ? 'Scheduled' : 'Cancelled'}
                        </Badge>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

