import { useEffect, useState } from 'react';
import { getMyTeacherAvailability } from '../../api/batchesApi';
import { Alert, Badge, Card, CardBody, CardHeader, PageLoader } from '../../components/ui';
import { getApiErrorMessage } from '../../utils/errors';
import { DAY_OPTIONS, minutesToTime12 } from '../../utils/time';

export function TeacherAvailabilityPage() {
  const [availability, setAvailability] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getMyTeacherAvailability()
      .then((data) => {
        if (active) setAvailability(data);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Failed to load availability.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <PageLoader message="Loading your availability…" />;

  if (error) {
    return (
      <div className="stack-md">
        <h1>My Availability</h1>
        <Alert tone="error">{error}</Alert>
      </div>
    );
  }

  const dayMap = new Map(DAY_OPTIONS.map((d) => [d.value, d.label]));

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>My Availability</h1>
          <p>
            Weekly working days and evening slots configured by Admin. Contact the studio admin to
            request changes.
          </p>
        </div>
        <Badge tone="info">Read-only</Badge>
      </div>

      <Card>
        <CardHeader title="Daily Limits & Instruments" />
        <CardBody>
          <div className="kv-list">
            <div className="kv-item">
              <div className="kv-label">Assigned Instrument(s)</div>
              <div className="kv-value">
                {(availability.instruments || []).map((i) => i.name).join(', ') || '—'}
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-label">Daily Capacity</div>
              <div className="kv-value">
                Max {availability.maxBatchesPerDay} batches · max {availability.maxStudentsPerDay}{' '}
                students/day
              </div>
            </div>
            <div className="kv-item" style={{ gridColumn: '1 / -1' }}>
              <div className="kv-label">Working Days</div>
              <div className="tag-list" style={{ marginTop: '0.35rem' }}>
                {(availability.workingDays || []).length ? (
                  availability.workingDays.map((d) => (
                    <Badge key={d} tone="accent">
                      {dayMap.get(d)}
                    </Badge>
                  ))
                ) : (
                  <span className="text-muted">None configured</span>
                )}
              </div>
            </div>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Weekly Evening Time Slots"
          subtitle="Studio hours: 3:00 PM – 9:00 PM (Asia/Kolkata)"
        />
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Day</th>
                <th>Start Time</th>
                <th>End Time</th>
              </tr>
            </thead>
            <tbody>
              {(availability.availabilitySlots || []).length === 0 ? (
                <tr>
                  <td colSpan={3} className="table-empty">
                    No specific time slots configured — full evening window (3:00 PM – 9:00 PM)
                    applies on your working days.
                  </td>
                </tr>
              ) : (
                availability.availabilitySlots.map((slot, idx) => (
                  <tr key={`${slot.dayOfWeek}-${slot.startMinutes}-${idx}`}>
                    <td>
                      <strong>{dayMap.get(slot.dayOfWeek)}</strong>
                    </td>
                    <td>{minutesToTime12(slot.startMinutes)}</td>
                    <td>{minutesToTime12(slot.endMinutes)}</td>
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

