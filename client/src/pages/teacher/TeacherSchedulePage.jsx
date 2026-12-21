import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { listMyTeacherBatches } from '../../api/batchesApi';
import { WeeklyCalendar } from '../../components/schedule/WeeklyCalendar';
import { Alert, Badge, Button, Card, Spinner } from '../../components/ui';
import { getApiErrorMessage } from '../../utils/errors';
import {
  addDaysToDateString,
  formatShortDate,
  getTodayIstDateString,
  getWeekDatesFrom,
} from '../../utils/time';

export function TeacherSchedulePage() {
  const today = getTodayIstDateString();
  const [anchorDate, setAnchorDate] = useState(today);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const weekDates = useMemo(() => getWeekDatesFrom(anchorDate), [anchorDate]);

  useEffect(() => {
    let active = true;
    listMyTeacherBatches({ from: weekDates[0], to: weekDates[6], status: 'all' })
      .then((rows) => {
        if (active) setBatches(rows);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Failed to load your weekly schedule.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [weekDates]);

  const scheduledCount = batches.filter((b) => b.status === 'scheduled').length;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>My Weekly Schedule</h1>
          <p>Read-only view of your assigned 1-hour evening batches (Asia/Kolkata).</p>
        </div>
        <Badge tone="info">{scheduledCount} scheduled this week</Badge>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <Card>
        <div className="toolbar">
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
          <Badge tone="neutral">Max 2 batches / day</Badge>
        </div>

        {loading ? (
          <div style={{ padding: '2.5rem', display: 'flex', justifyContent: 'center' }}>
            <Spinner label="Loading schedule" />
          </div>
        ) : (
          <WeeklyCalendar
            weekDates={weekDates}
            batches={batches}
            renderMeta={(batch) => (
              <>
                <div className="event-meta">
                  {batch.room?.code} · {batch.room?.name}
                </div>
                <div className="event-meta">
                  {(batch.students || []).map((s) => s.name).join(', ') || 'No students'}
                </div>
              </>
            )}
          />
        )}
      </Card>
    </div>
  );
}

