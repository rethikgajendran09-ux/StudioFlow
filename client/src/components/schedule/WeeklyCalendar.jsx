import { Badge } from '../ui';
import { formatShortDate, getTodayIstDateString, minutesToTime12 } from '../../utils/time';

export function WeeklyCalendar({
  weekDates,
  batches,
  renderMeta,
  onSelectBatch,
}) {
  const today = getTodayIstDateString();
  const byDate = new Map(weekDates.map((d) => [d, []]));

  for (const batch of batches) {
    if (byDate.has(batch.date)) {
      byDate.get(batch.date).push(batch);
    }
  }

  return (
    <div className="week-grid">
      {weekDates.map((dateStr) => {
        const dayBatches = (byDate.get(dateStr) || []).sort(
          (a, b) => a.startMinutes - b.startMinutes
        );
        const isToday = dateStr === today;
        return (
          <div className={`week-col ${isToday ? 'today' : ''}`} key={dateStr}>
            <div className="week-col-header">
              <span>{formatShortDate(dateStr)}</span>
              {dayBatches.length > 0 && <Badge tone="neutral">{dayBatches.length}</Badge>}
            </div>

            {dayBatches.length === 0 ? (
              <div className="week-empty">No classes</div>
            ) : (
              dayBatches.map((batch) => {
                const Tag = onSelectBatch ? 'button' : 'div';
                return (
                  <Tag
                    key={batch._id}
                    type={onSelectBatch ? 'button' : undefined}
                    onClick={onSelectBatch ? () => onSelectBatch(batch) : undefined}
                    className={[
                      'event-card',
                      onSelectBatch ? 'clickable' : '',
                      batch.status === 'cancelled' ? 'cancelled' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    <div className="event-time">
                      {minutesToTime12(batch.startMinutes)} – {minutesToTime12(batch.endMinutes)}
                    </div>
                    <div className="event-title">{batch.instrument?.name || 'Class'}</div>
                    {renderMeta(batch)}
                    {batch.status === 'cancelled' && (
                      <div style={{ marginTop: '2px' }}>
                        <Badge tone="danger">Cancelled</Badge>
                      </div>
                    )}
                  </Tag>
                );
              })
            )}
          </div>
        );
      })}
    </div>
  );
}

