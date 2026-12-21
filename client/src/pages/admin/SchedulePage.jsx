import { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  List,
  Pencil,
  Plus,
  Search,
} from 'lucide-react';
import { cancelBatch, createBatch, listBatches, updateBatch } from '../../api/batchesApi';
import { listInstruments } from '../../api/instrumentsApi';
import { listRooms } from '../../api/roomsApi';
import { listStudents } from '../../api/studentsApi';
import { listTeachers } from '../../api/teachersApi';
import { WeeklyCalendar } from '../../components/schedule/WeeklyCalendar';
import {
  Alert,
  Badge,
  Button,
  Card,
  Modal,
  PageLoader,
  Spinner,
} from '../../components/ui';
import { getApiErrorMessage, getApiFieldErrors } from '../../utils/errors';
import {
  addDaysToDateString,
  CLASS_START_OPTIONS,
  formatFullDate,
  formatShortDate,
  getTodayIstDateString,
  getWeekDatesFrom,
  minutesToTime12,
} from '../../utils/time';

const EMPTY_FORM = {
  date: '',
  startMinutes: '960', // 4:00 PM
  instrumentId: '',
  teacherId: '',
  roomId: '',
  studentIds: [],
  notes: '',
};

export function SchedulePage() {
  const today = getTodayIstDateString();
  const [viewMode, setViewMode] = useState('daily'); // daily | weekly | list
  const [anchorDate, setAnchorDate] = useState(today);
  const [listFrom, setListFrom] = useState(today);
  const [listTo, setListTo] = useState(addDaysToDateString(today, 30));

  const [teacherFilter, setTeacherFilter] = useState('');
  const [instrumentFilter, setInstrumentFilter] = useState('');
  const [roomFilter, setRoomFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [batches, setBatches] = useState([]);
  const [instruments, setInstruments] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [students, setStudents] = useState([]);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  const [banner, setBanner] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ ...EMPTY_FORM, date: today });
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [cancelling, setCancelling] = useState(false);

  const weekDates = useMemo(() => getWeekDatesFrom(anchorDate), [anchorDate]);

  useEffect(() => {
    let active = true;
    Promise.all([
      listInstruments({ status: 'all' }),
      listTeachers({ status: 'all' }),
      listRooms({ status: 'all' }),
      listStudents({ status: 'all' }),
    ])
      .then(([instRows, teacherRows, roomRows, studentRows]) => {
        if (!active) return;
        setInstruments(instRows);
        setTeachers(teacherRows);
        setRooms(roomRows);
        setStudents(studentRows);
      })
      .catch((err) => {
        if (active) {
          setBanner({
            tone: 'error',
            text: getApiErrorMessage(err, 'Failed to load studio resources.'),
          });
        }
      })
      .finally(() => {
        if (active) setLoadingMeta(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const params = {
      status: statusFilter,
      teacherId: teacherFilter || undefined,
      instrumentId: instrumentFilter || undefined,
      roomId: roomFilter || undefined,
    };

    if (viewMode === 'daily') {
      params.date = anchorDate;
    } else if (viewMode === 'weekly') {
      params.from = weekDates[0];
      params.to = weekDates[6];
    } else {
      if (listFrom) params.from = listFrom;
      if (listTo) params.to = listTo;
    }

    listBatches(params)
      .then((rows) => {
        if (active) setBatches(rows);
      })
      .catch((err) => {
        if (active) {
          setBanner({
            tone: 'error',
            text: getApiErrorMessage(err, 'Failed to load scheduled batches.'),
          });
        }
      })
      .finally(() => {
        if (active) setLoadingBatches(false);
      });

    return () => {
      active = false;
    };
  }, [
    viewMode,
    anchorDate,
    weekDates,
    listFrom,
    listTo,
    teacherFilter,
    instrumentFilter,
    roomFilter,
    statusFilter,
    reloadTick,
  ]);

  const activeInstruments = useMemo(() => instruments.filter((i) => i.isActive), [instruments]);
  const activeRooms = useMemo(() => rooms.filter((r) => r.isActive), [rooms]);
  const activeTeachers = useMemo(() => teachers.filter((t) => t.isActive), [teachers]);
  const activeStudents = useMemo(() => students.filter((s) => s.isActive), [students]);

  const eligibleTeachers = useMemo(() => {
    if (!form.instrumentId) return activeTeachers;
    return activeTeachers.filter((t) =>
      (t.instruments || []).some((inst) => String(inst._id) === String(form.instrumentId))
    );
  }, [activeTeachers, form.instrumentId]);

  const eligibleRooms = useMemo(() => {
    if (!form.instrumentId) return activeRooms;
    return activeRooms.filter(
      (r) =>
        !r.supportedInstruments?.length ||
        r.supportedInstruments.some((inst) => String(inst._id) === String(form.instrumentId))
    );
  }, [activeRooms, form.instrumentId]);

  const filteredModalStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return activeStudents;
    return activeStudents.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q)
    );
  }, [activeStudents, studentSearch]);

  const selectedRoomObj = rooms.find((r) => String(r._id) === String(form.roomId));
  const maxAllowedStudents = Math.min(selectedRoomObj?.capacity ?? 2, 2);

  function openCreateModal(preset = {}) {
    setEditing(null);
    setFormError('');
    setFieldErrors({});
    setStudentSearch('');
    setForm({
      ...EMPTY_FORM,
      date: preset.date || anchorDate,
      startMinutes: String(preset.startMinutes ?? 960),
      roomId: preset.roomId || '',
    });
    setModalOpen(true);
  }

  function openEditModal(batch) {
    if (batch.status === 'cancelled') return;
    setEditing(batch);
    setFormError('');
    setFieldErrors({});
    setStudentSearch('');
    setForm({
      date: batch.date,
      startMinutes: String(batch.startMinutes),
      instrumentId: batch.instrument?._id || '',
      teacherId: batch.teacher?._id || '',
      roomId: batch.room?._id || '',
      studentIds: (batch.students || []).map((s) => s._id),
      notes: batch.notes || '',
    });
    setModalOpen(true);
  }

  function handleInstrumentChange(nextInstrumentId) {
    setForm((prev) => {
      const stillValidTeacher = activeTeachers.some(
        (t) =>
          String(t._id) === String(prev.teacherId) &&
          (t.instruments || []).some((i) => String(i._id) === String(nextInstrumentId))
      );
      return {
        ...prev,
        instrumentId: nextInstrumentId,
        teacherId: stillValidTeacher ? prev.teacherId : '',
      };
    });
  }

  function toggleStudentSelection(stuId) {
    setForm((prev) => {
      const exists = prev.studentIds.includes(stuId);
      if (exists) {
        return { ...prev, studentIds: prev.studentIds.filter((id) => id !== stuId) };
      }
      if (prev.studentIds.length >= maxAllowedStudents) {
        setFieldErrors((errs) => ({
          ...errs,
          studentIds: `Maximum ${maxAllowedStudents} student(s) allowed for this batch.`,
        }));
        return prev;
      }
      setFieldErrors((errs) => {
        const next = { ...errs };
        delete next.studentIds;
        return next;
      });
      return { ...prev, studentIds: [...prev.studentIds, stuId] };
    });
  }

  async function handleSave(event) {
    event.preventDefault();
    setFormError('');
    setFieldErrors({});

    const clientErrors = {};
    if (!form.date) clientErrors.date = 'Select a date.';
    if (!form.instrumentId) clientErrors.instrumentId = 'Select an instrument.';
    if (!form.teacherId) clientErrors.teacherId = 'Select a teacher.';
    if (!form.roomId) clientErrors.roomId = 'Select a room.';
    if (form.studentIds.length === 0) clientErrors.studentIds = 'Select 1 or 2 students.';
    if (form.studentIds.length > maxAllowedStudents) {
      clientErrors.studentIds = `Maximum ${maxAllowedStudents} student(s) allowed.`;
    }
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    const payload = {
      date: form.date,
      startMinutes: Number(form.startMinutes),
      endMinutes: Number(form.startMinutes) + 60,
      instrumentId: form.instrumentId,
      teacherId: form.teacherId,
      roomId: form.roomId,
      studentIds: form.studentIds,
      notes: form.notes.trim(),
    };

    setSaving(true);
    try {
      if (editing) {
        await updateBatch(editing._id, payload);
        setBanner({ tone: 'success', text: `Batch updated for ${payload.date}.` });
      } else {
        await createBatch(payload);
        setBanner({ tone: 'success', text: `Batch scheduled for ${payload.date}.` });
      }
      setModalOpen(false);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Unable to schedule batch.'));
      setFieldErrors(getApiFieldErrors(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    setCancelling(true);
    setCancelError('');
    try {
      await cancelBatch(cancelTarget._id, cancelReason.trim());
      setBanner({
        tone: 'success',
        text: `Cancelled batch on ${cancelTarget.date} (${minutesToTime12(cancelTarget.startMinutes)}). Historical record preserved.`,
      });
      setCancelTarget(null);
      setCancelReason('');
      setReloadTick((t) => t + 1);
    } catch (err) {
      setCancelError(getApiErrorMessage(err, 'Unable to cancel batch.'));
    } finally {
      setCancelling(false);
    }
  }

  function shiftDate(deltaDays) {
    setAnchorDate((prev) => addDaysToDateString(prev, deltaDays));
  }

  if (loadingMeta) return <PageLoader message="Loading scheduling dashboard…" />;

  const displayedRooms = roomFilter
    ? rooms.filter((r) => String(r._id) === String(roomFilter))
    : activeRooms;

  const scheduledCount = batches.filter((b) => b.status === 'scheduled').length;
  const cancelledCount = batches.filter((b) => b.status === 'cancelled').length;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>Scheduling &amp; Batches</h1>
          <p>
            Allocate 1-hour evening classes (3:00 PM – 9:00 PM IST). Max 2 students/batch, max 2
            batches/teacher/day, with live conflict validation.
          </p>
        </div>
        <Button variant="primary" onClick={() => openCreateModal()}>
          <Plus size={16} />
          <span>Create Batch</span>
        </Button>
      </div>

      {banner && (
        <Alert tone={banner.tone}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'center' }}>
            <span>{banner.text}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBanner(null)}>
              Dismiss
            </button>
          </div>
        </Alert>
      )}

      <Card>
        <div className="toolbar">
          <div className="tab-bar" role="tablist" aria-label="Schedule view">
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'daily'}
              className={`tab-btn ${viewMode === 'daily' ? 'active' : ''}`}
              onClick={() => setViewMode('daily')}
            >
              <Calendar size={14} />
              <span>Daily</span>
            </button>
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
              <span>Batch List</span>
            </button>
          </div>

          {viewMode !== 'list' ? (
            <div className="date-nav">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => shiftDate(viewMode === 'daily' ? -1 : -7)}
                aria-label="Previous"
              >
                <ChevronLeft size={15} />
              </Button>
              <span className="date-nav-label">
                {viewMode === 'daily'
                  ? formatShortDate(anchorDate)
                  : `${formatShortDate(weekDates[0])} – ${formatShortDate(weekDates[6])}`}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => shiftDate(viewMode === 'daily' ? 1 : 7)}
                aria-label="Next"
              >
                <ChevronRight size={15} />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setAnchorDate(today)}>
                Today
              </Button>
            </div>
          ) : (
            <div className="date-nav">
              <input
                type="date"
                className="input"
                aria-label="From date"
                value={listFrom}
                onChange={(e) => setListFrom(e.target.value)}
                style={{ width: 'auto' }}
              />
              <span className="text-muted">to</span>
              <input
                type="date"
                className="input"
                aria-label="To date"
                value={listTo}
                onChange={(e) => setListTo(e.target.value)}
                style={{ width: 'auto' }}
              />
            </div>
          )}
        </div>

        <div className="toolbar" style={{ background: 'var(--color-bg)' }}>
          <div className="toolbar-filters">
            <select
              className="select"
              aria-label="Filter by teacher"
              value={teacherFilter}
              onChange={(e) => setTeacherFilter(e.target.value)}
            >
              <option value="">All teachers</option>
              {teachers.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.name}
                  {!t.isActive ? ' (inactive)' : ''}
                </option>
              ))}
            </select>

            <select
              className="select"
              aria-label="Filter by instrument"
              value={instrumentFilter}
              onChange={(e) => setInstrumentFilter(e.target.value)}
            >
              <option value="">All instruments</option>
              {instruments.map((i) => (
                <option key={i._id} value={i._id}>
                  {i.name}
                </option>
              ))}
            </select>

            <select
              className="select"
              aria-label="Filter by room"
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
            >
              <option value="">All rooms</option>
              {rooms.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.code} — {r.name}
                </option>
              ))}
            </select>

            <select
              className="select"
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="scheduled">Scheduled</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="tag-list">
            <Badge tone="success">{scheduledCount} scheduled</Badge>
            {cancelledCount > 0 && <Badge tone="danger">{cancelledCount} cancelled</Badge>}
          </div>
        </div>

        {loadingBatches ? (
          <div style={{ padding: '2.5rem', display: 'flex', justifyContent: 'center' }}>
            <Spinner label="Loading schedule" />
          </div>
        ) : viewMode === 'daily' ? (
          <div>
            <div style={{ padding: '0.75rem 1.25rem', borderBottom: '1px solid var(--color-border)', fontSize: 'var(--text-sm)', color: 'var(--color-text-secondary)' }}>
              <strong>{formatFullDate(anchorDate)}</strong> · Click an existing scheduled batch to
              edit, or click &ldquo;+ Book&rdquo; in any open room slot.
            </div>
            <div className="daily-grid-wrap">
              <table className="daily-grid">
                <thead>
                  <tr>
                    <th>Time (IST)</th>
                    {displayedRooms.map((room) => (
                      <th key={room._id}>
                        <div>{room.code}</div>
                        <div className="detail-row-sub">{room.name}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {CLASS_START_OPTIONS.map((slot) => (
                    <tr key={slot.value}>
                      <td className="time-col">{slot.label}</td>
                      {displayedRooms.map((room) => {
                        const cellBatches = batches.filter(
                          (b) =>
                            String(b.room?._id) === String(room._id) &&
                            b.startMinutes < slot.value + 60 &&
                            b.endMinutes > slot.value
                        );
                        return (
                          <td key={`${room._id}-${slot.value}`}>
                            {cellBatches.length === 0 ? (
                              <div className="daily-cell-empty">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    openCreateModal({
                                      date: anchorDate,
                                      startMinutes: slot.value,
                                      roomId: room._id,
                                    })
                                  }
                                >
                                  + Book
                                </Button>
                              </div>
                            ) : (
                              <div className="daily-cell-stack">
                                {cellBatches.map((batch) => (
                                  <button
                                    key={batch._id}
                                    type="button"
                                    onClick={() =>
                                      batch.status === 'scheduled' ? openEditModal(batch) : undefined
                                    }
                                    className={`event-card ${
                                      batch.status === 'scheduled' ? 'clickable' : 'cancelled'
                                    }`}
                                  >
                                    <div className="event-title">
                                      {batch.instrument?.name} ·{' '}
                                      {minutesToTime12(batch.startMinutes)}
                                    </div>
                                    <div className="event-meta">{batch.teacher?.name}</div>
                                    <div className="event-meta">
                                      {(batch.students || []).map((s) => s.name).join(', ')}
                                    </div>
                                    {batch.status === 'cancelled' && (
                                      <Badge tone="danger">Cancelled</Badge>
                                    )}
                                  </button>
                                ))}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : viewMode === 'weekly' ? (
          <WeeklyCalendar
            weekDates={weekDates}
            batches={batches}
            onSelectBatch={(batch) =>
              batch.status === 'scheduled' ? openEditModal(batch) : undefined
            }
            renderMeta={(batch) => (
              <>
                <div className="event-meta">
                  {batch.room?.code} · {batch.teacher?.name}
                </div>
                <div className="event-meta">
                  {(batch.students || []).map((s) => s.name).join(', ')}
                </div>
              </>
            )}
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date &amp; Time</th>
                  <th>Instrument</th>
                  <th>Teacher</th>
                  <th>Room</th>
                  <th>Students</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {batches.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="table-empty">
                      No batches found for the selected filters.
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
                      <td>{batch.teacher?.name || '—'}</td>
                      <td>
                        <span className="mono">{batch.room?.code}</span>
                        <div className="detail-row-sub">{batch.room?.name}</div>
                      </td>
                      <td>
                        {(batch.students || []).map((s) => s.name).join(', ') || '—'}
                        <div className="detail-row-sub">
                          {batch.students?.length || 0} / 2 student(s)
                        </div>
                      </td>
                      <td>
                        <Badge tone={batch.status === 'scheduled' ? 'success' : 'danger'}>
                          {batch.status === 'scheduled' ? 'Scheduled' : 'Cancelled'}
                        </Badge>
                        {batch.cancellationReason && (
                          <div className="detail-row-sub">{batch.cancellationReason}</div>
                        )}
                      </td>
                      <td>
                        {batch.status === 'scheduled' ? (
                          <div className="row-actions">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditModal(batch)}
                              aria-label="Edit batch"
                              title="Edit"
                            >
                              <Pencil size={14} />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setCancelError('');
                                setCancelReason('');
                                setCancelTarget(batch);
                              }}
                              aria-label="Cancel batch"
                              title="Cancel batch"
                              style={{ color: 'var(--color-danger)' }}
                            >
                              <Ban size={14} />
                            </Button>
                          </div>
                        ) : (
                          <span className="text-muted" style={{ fontSize: 'var(--text-xs)' }}>
                            Archived
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Create / Edit Batch Modal */}
      <Modal
        open={modalOpen}
        onClose={saving ? undefined : () => setModalOpen(false)}
        title={editing ? 'Edit Scheduled Batch' : 'Create New Batch'}
        subtitle="Validates availability, conflicts, capacity (max 2), daily teacher limit (max 2), and 3 PM – 9 PM hours."
        size="lg"
        footer={
          <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', gap: '0.75rem', alignItems: 'center' }}>
            <div>
              {editing && editing.status === 'scheduled' && (
                <Button
                  variant="danger-outline"
                  size="sm"
                  disabled={saving}
                  onClick={() => {
                    const target = editing;
                    setModalOpen(false);
                    setCancelError('');
                    setCancelReason('');
                    setCancelTarget(target);
                  }}
                >
                  <Ban size={14} />
                  <span>Cancel batch</span>
                </Button>
              )}
            </div>
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
                Close
              </Button>
              <Button type="submit" form="batch-form" variant="primary" disabled={saving}>
                {saving ? (
                  <>
                    <Spinner size="sm" light label="Saving" />
                    <span>Saving…</span>
                  </>
                ) : editing ? (
                  'Save changes'
                ) : (
                  'Schedule batch'
                )}
              </Button>
            </div>
          </div>
        }
      >
        <form id="batch-form" onSubmit={handleSave} className="stack-md" noValidate>
          {formError && <Alert tone="error">{formError}</Alert>}

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="batch-date" className="field-label">
                Class date *
              </label>
              <input
                id="batch-date"
                type="date"
                className="input"
                value={form.date}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                disabled={saving}
              />
              {fieldErrors.date && <span className="field-error">{fieldErrors.date}</span>}
            </div>

            <div className="field">
              <label htmlFor="batch-time" className="field-label">
                1-hour time slot (IST) *
              </label>
              <select
                id="batch-time"
                className="select"
                value={form.startMinutes}
                onChange={(e) => setForm((f) => ({ ...f, startMinutes: e.target.value }))}
                disabled={saving}
              >
                {CLASS_START_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {fieldErrors.startMinutes && (
                <span className="field-error">{fieldErrors.startMinutes}</span>
              )}
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="batch-instrument" className="field-label">
                Instrument *
              </label>
              <select
                id="batch-instrument"
                className="select"
                value={form.instrumentId}
                onChange={(e) => handleInstrumentChange(e.target.value)}
                disabled={saving}
              >
                <option value="">Select instrument…</option>
                {activeInstruments.map((i) => (
                  <option key={i._id} value={i._id}>
                    {i.name}
                  </option>
                ))}
              </select>
              {fieldErrors.instrumentId && (
                <span className="field-error">{fieldErrors.instrumentId}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="batch-teacher" className="field-label">
                Teacher *
              </label>
              <select
                id="batch-teacher"
                className="select"
                value={form.teacherId}
                onChange={(e) => setForm((f) => ({ ...f, teacherId: e.target.value }))}
                disabled={saving || !form.instrumentId}
              >
                <option value="">
                  {form.instrumentId ? 'Select teacher…' : 'Select an instrument first'}
                </option>
                {eligibleTeachers.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.name}
                  </option>
                ))}
              </select>
              {fieldErrors.teacherId && (
                <span className="field-error">{fieldErrors.teacherId}</span>
              )}
            </div>
          </div>

          <div className="field">
            <label htmlFor="batch-room" className="field-label">
              Music room *
            </label>
            <select
              id="batch-room"
              className="select"
              value={form.roomId}
              onChange={(e) => setForm((f) => ({ ...f, roomId: e.target.value }))}
              disabled={saving}
            >
              <option value="">Select room…</option>
              {eligibleRooms.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.code} — {r.name} (max {r.capacity})
                </option>
              ))}
            </select>
            {fieldErrors.roomId && <span className="field-error">{fieldErrors.roomId}</span>}
          </div>

          <div className="field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <span className="field-label">
                Students * ({form.studentIds.length} / {maxAllowedStudents} selected)
              </span>
            </div>
            <div className="input-wrap">
              <span className="input-icon" aria-hidden="true">
                <Search size={14} />
              </span>
              <input
                type="search"
                className="input input-with-icon"
                placeholder="Filter active students…"
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                disabled={saving}
              />
            </div>
            {filteredModalStudents.length === 0 ? (
              <span className="field-hint">
                No active students found. Register students first under Students.
              </span>
            ) : (
              <div
                className="checkbox-grid"
                style={{
                  maxHeight: '140px',
                  overflowY: 'auto',
                  padding: '0.5rem',
                  border: '1px solid var(--color-border)',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                {filteredModalStudents.map((stu) => {
                  const selected = form.studentIds.includes(stu._id);
                  return (
                    <label
                      key={stu._id}
                      className={`check-chip ${selected ? 'selected' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleStudentSelection(stu._id)}
                        disabled={saving}
                      />
                      <span>{stu.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
            {fieldErrors.studentIds && (
              <span className="field-error">{fieldErrors.studentIds}</span>
            )}
          </div>

          <div className="field">
            <label htmlFor="batch-notes" className="field-label">
              Notes
            </label>
            <textarea
              id="batch-notes"
              className="textarea"
              placeholder="Optional lesson or room setup notes…"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              disabled={saving}
            />
          </div>
        </form>
      </Modal>

      {/* Cancel Batch Modal (preserves historical record) */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={cancelling ? undefined : () => setCancelTarget(null)}
        title="Cancel Scheduled Batch?"
        subtitle="The record is preserved as cancelled and the room, teacher, and student slots are released."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelTarget(null)} disabled={cancelling}>
              Keep batch
            </Button>
            <Button variant="danger" onClick={handleConfirmCancel} disabled={cancelling}>
              {cancelling ? (
                <>
                  <Spinner size="sm" light label="Cancelling" />
                  <span>Cancelling…</span>
                </>
              ) : (
                'Confirm cancellation'
              )}
            </Button>
          </>
        }
      >
        <div className="stack-md">
          {cancelError && <Alert tone="error">{cancelError}</Alert>}
          <p className="text-secondary" style={{ fontSize: 'var(--text-sm)' }}>
            Cancel <strong>{cancelTarget?.instrument?.name}</strong> with{' '}
            <strong>{cancelTarget?.teacher?.name}</strong> on{' '}
            <strong>{cancelTarget?.date}</strong> (
            {cancelTarget ? minutesToTime12(cancelTarget.startMinutes) : ''})?
          </p>
          <div className="field">
            <label htmlFor="cancel-reason" className="field-label">
              Cancellation reason (optional)
            </label>
            <textarea
              id="cancel-reason"
              className="textarea"
              placeholder="e.g. Teacher unavailable / studio maintenance…"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              disabled={cancelling}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

