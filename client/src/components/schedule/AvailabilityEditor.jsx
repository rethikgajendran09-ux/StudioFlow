import { Plus, Trash2 } from 'lucide-react';
import { Button } from '../ui';
import { DAY_OPTIONS, EVENING_TIME_OPTIONS } from '../../utils/time';

const START_OPTIONS = EVENING_TIME_OPTIONS.slice(0, -2); // 3:00 PM .. 8:00 PM
const END_OPTIONS = EVENING_TIME_OPTIONS.slice(2); // 4:00 PM .. 9:00 PM

export function AvailabilityEditor({
  preferredDays,
  availabilitySlots,
  notes,
  disabled = false,
  fieldErrors = {},
  onChangeDays,
  onChangeSlots,
  onChangeNotes,
}) {
  function toggleDay(dayValue) {
    const exists = preferredDays.includes(dayValue);
    const next = exists
      ? preferredDays.filter((d) => d !== dayValue)
      : [...preferredDays, dayValue].sort((a, b) => a - b);
    onChangeDays(next);
  }

  function addSlot() {
    const defaultDay = preferredDays[0] ?? 1;
    onChangeSlots([
      ...availabilitySlots,
      { dayOfWeek: defaultDay, startMinutes: 960, endMinutes: 1080 },
    ]);
  }

  function updateSlot(index, key, val) {
    onChangeSlots(
      availabilitySlots.map((slot, idx) =>
        idx === index ? { ...slot, [key]: Number(val) } : slot
      )
    );
  }

  function removeSlot(index) {
    onChangeSlots(availabilitySlots.filter((_, idx) => idx !== index));
  }

  return (
    <div className="stack-md">
      <div className="field">
        <span className="field-label">Preferred available days *</span>
        <div className="checkbox-grid">
          {DAY_OPTIONS.map((day) => {
            const selected = preferredDays.includes(day.value);
            return (
              <label key={day.value} className={`check-chip ${selected ? 'selected' : ''}`}>
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => toggleDay(day.value)}
                  disabled={disabled}
                />
                <span>{day.short}</span>
              </label>
            );
          })}
        </div>
        {fieldErrors.preferredDays && (
          <span className="field-error">{fieldErrors.preferredDays}</span>
        )}
      </div>

      <div className="field">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
          <span className="field-label">Weekly evening time slots (3:00 PM – 9:00 PM)</span>
          <Button variant="secondary" size="sm" onClick={addSlot} disabled={disabled}>
            <Plus size={13} />
            <span>Add slot</span>
          </Button>
        </div>

        {availabilitySlots.length === 0 ? (
          <span className="field-hint">
            No specific time slots added. Leaving this empty allows scheduling any evening slot
            (3:00 PM – 9:00 PM) on the selected preferred days.
          </span>
        ) : (
          <div className="slot-editor">
            {availabilitySlots.map((slot, idx) => (
              <div className="slot-row" key={`${slot.dayOfWeek}-${slot.startMinutes}-${idx}`}>
                <select
                  className="select"
                  aria-label={`Availability slot ${idx + 1} day`}
                  value={slot.dayOfWeek}
                  onChange={(e) => updateSlot(idx, 'dayOfWeek', e.target.value)}
                  disabled={disabled}
                >
                  {DAY_OPTIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <select
                  className="select"
                  aria-label={`Availability slot ${idx + 1} start`}
                  value={slot.startMinutes}
                  onChange={(e) => updateSlot(idx, 'startMinutes', e.target.value)}
                  disabled={disabled}
                >
                  {START_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <select
                  className="select"
                  aria-label={`Availability slot ${idx + 1} end`}
                  value={slot.endMinutes}
                  onChange={(e) => updateSlot(idx, 'endMinutes', e.target.value)}
                  disabled={disabled}
                >
                  {END_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => removeSlot(idx)}
                  aria-label={`Remove slot ${idx + 1}`}
                  disabled={disabled}
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            ))}
          </div>
        )}
        {fieldErrors.availabilitySlots && (
          <span className="field-error">{fieldErrors.availabilitySlots}</span>
        )}
      </div>

      {onChangeNotes && (
        <div className="field">
          <label htmlFor="avail-notes" className="field-label">
            Notes
          </label>
          <textarea
            id="avail-notes"
            className="textarea"
            placeholder="Optional scheduling preference notes (e.g. prefers after 5 PM on school days)…"
            value={notes}
            onChange={(e) => onChangeNotes(e.target.value)}
            disabled={disabled}
          />
        </div>
      )}
    </div>
  );
}

