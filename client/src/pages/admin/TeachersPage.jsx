import { useEffect, useState } from 'react';
import { Pencil, Plus, Power, Search, Trash2 } from 'lucide-react';
import { listInstruments } from '../../api/instrumentsApi';
import {
  createTeacher,
  listTeachers,
  toggleTeacherStatus,
  updateTeacher,
} from '../../api/teachersApi';
import {
  Alert,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Modal,
  PageLoader,
  Spinner,
} from '../../components/ui';
import { getApiErrorMessage, getApiFieldErrors } from '../../utils/errors';
import { DAY_OPTIONS, EVENING_TIME_OPTIONS } from '../../utils/time';

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  password: '',
  instruments: [],
  specialization: '',
  bio: '',
  experienceYears: '0',
  workingDays: [1, 2, 3, 4, 5, 6],
  availabilitySlots: [],
};

const START_TIME_OPTIONS = EVENING_TIME_OPTIONS.slice(0, -1); // 3:00 PM .. 8:30 PM
const END_TIME_OPTIONS = EVENING_TIME_OPTIONS.slice(1); // 3:30 PM .. 9:00 PM

export function TeachersPage() {
  const [teachers, setTeachers] = useState([]);
  const [instruments, setInstruments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [instrumentFilter, setInstrumentFilter] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  const [banner, setBanner] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [confirmState, setConfirmState] = useState(null);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [confirmError, setConfirmError] = useState('');

  useEffect(() => {
    let active = true;
    listInstruments({ status: 'all' })
      .then((rows) => {
        if (active) setInstruments(rows);
      })
      .catch(() => {
        // Handled when opening form or via main load error
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      listTeachers({
        search: search.trim(),
        status: statusFilter,
        instrumentId: instrumentFilter || undefined,
      })
        .then((rows) => {
          if (active) setTeachers(rows);
        })
        .catch((err) => {
          if (active) {
            setBanner({ tone: 'error', text: getApiErrorMessage(err, 'Failed to load teachers.') });
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [search, statusFilter, instrumentFilter, reloadTick]);

  function openCreateModal() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setFieldErrors({});
    setModalOpen(true);
  }

  function openEditModal(teacher) {
    setEditing(teacher);
    setForm({
      name: teacher.name || '',
      email: teacher.email || '',
      phone: teacher.phone || '',
      password: '',
      instruments: (teacher.instruments || []).map((inst) => inst._id),
      specialization: teacher.specialization || '',
      bio: teacher.bio || '',
      experienceYears: String(teacher.experienceYears ?? 0),
      workingDays: Array.isArray(teacher.workingDays) ? [...teacher.workingDays] : [1, 2, 3, 4, 5, 6],
      availabilitySlots: Array.isArray(teacher.availabilitySlots)
        ? teacher.availabilitySlots.map((slot) => ({ ...slot }))
        : [],
    });
    setFormError('');
    setFieldErrors({});
    setModalOpen(true);
  }

  function toggleInstrument(instId) {
    setForm((prev) => {
      const exists = prev.instruments.includes(instId);
      return {
        ...prev,
        instruments: exists
          ? prev.instruments.filter((id) => id !== instId)
          : [...prev.instruments, instId],
      };
    });
  }

  function toggleWorkingDay(dayVal) {
    setForm((prev) => {
      const exists = prev.workingDays.includes(dayVal);
      return {
        ...prev,
        workingDays: exists
          ? prev.workingDays.filter((d) => d !== dayVal)
          : [...prev.workingDays, dayVal].sort((a, b) => a - b),
      };
    });
  }

  function addAvailabilitySlot() {
    const defaultDay = form.workingDays[0] ?? 1;
    setForm((prev) => ({
      ...prev,
      availabilitySlots: [
        ...prev.availabilitySlots,
        { dayOfWeek: defaultDay, startMinutes: 960, endMinutes: 1080 }, // 4:00 PM - 6:00 PM
      ],
    }));
  }

  function updateSlot(index, key, value) {
    setForm((prev) => ({
      ...prev,
      availabilitySlots: prev.availabilitySlots.map((slot, idx) =>
        idx === index ? { ...slot, [key]: Number(value) } : slot
      ),
    }));
  }

  function removeSlot(index) {
    setForm((prev) => ({
      ...prev,
      availabilitySlots: prev.availabilitySlots.filter((_, idx) => idx !== index),
    }));
  }

  async function handleSave(event) {
    event.preventDefault();
    setFormError('');
    setFieldErrors({});

    const clientErrors = {};
    if (!form.name.trim()) clientErrors.name = 'Teacher name is required.';
    if (!form.email.trim()) clientErrors.email = 'Email address is required.';
    if (!form.phone.trim()) clientErrors.phone = 'Phone number is required.';
    if (!editing && !form.password) clientErrors.password = 'Initial password is required.';
    if (form.instruments.length === 0) {
      clientErrors.instruments = 'Assign at least one instrument.';
    }
    if (form.workingDays.length === 0) {
      clientErrors.workingDays = 'Select at least one working day.';
    }
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      instruments: form.instruments,
      specialization: form.specialization.trim(),
      bio: form.bio.trim(),
      experienceYears: Number(form.experienceYears || 0),
      workingDays: form.workingDays,
      availabilitySlots: form.availabilitySlots.map((s) => ({
        dayOfWeek: Number(s.dayOfWeek),
        startMinutes: Number(s.startMinutes),
        endMinutes: Number(s.endMinutes),
      })),
    };
    if (!editing) {
      payload.password = form.password;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateTeacher(editing._id, payload);
        setBanner({ tone: 'success', text: `Updated teacher "${payload.name}".` });
      } else {
        await createTeacher(payload);
        setBanner({ tone: 'success', text: `Added teacher "${payload.name}".` });
      }
      setModalOpen(false);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Unable to save teacher.'));
      setFieldErrors(getApiFieldErrors(err));
    } finally {
      setSaving(false);
    }
  }

  function promptStatusToggle(teacher) {
    setConfirmError('');
    setConfirmState({
      teacher,
      nextActive: !teacher.isActive,
      title: teacher.isActive ? 'Deactivate teacher?' : 'Activate teacher?',
      message: teacher.isActive
        ? `Deactivating "${teacher.name}" will immediately revoke their portal sign-in access while keeping their profile history.`
        : `Reactivate "${teacher.name}" and restore their Teacher Portal sign-in access?`,
      confirmLabel: teacher.isActive ? 'Deactivate' : 'Activate',
      tone: teacher.isActive ? 'danger' : 'primary',
    });
  }

  async function handleConfirm() {
    if (!confirmState) return;
    setConfirmLoading(true);
    setConfirmError('');
    try {
      await toggleTeacherStatus(confirmState.teacher._id, confirmState.nextActive);
      setBanner({
        tone: 'success',
        text: `"${confirmState.teacher.name}" is now ${confirmState.nextActive ? 'active' : 'inactive'}.`,
      });
      setConfirmState(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setConfirmError(getApiErrorMessage(err, 'Could not update teacher status.'));
    } finally {
      setConfirmLoading(false);
    }
  }

  if (loading) return <PageLoader message="Loading teachers…" />;

  const dayMap = new Map(DAY_OPTIONS.map((d) => [d.value, d.short]));

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>Teachers</h1>
          <p>
            Manage teacher accounts, assigned instruments, contact details, and evening availability
            windows (3:00 PM – 9:00 PM).
          </p>
        </div>
        <Button variant="primary" onClick={openCreateModal}>
          <Plus size={16} />
          <span>Add Teacher</span>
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
          <div className="toolbar-filters">
            <div className="input-wrap search-input-wrap">
              <span className="input-icon" aria-hidden="true">
                <Search size={15} />
              </span>
              <input
                type="search"
                className="input input-with-icon"
                placeholder="Search name, email, phone…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="select"
              aria-label="Filter teachers by instrument"
              value={instrumentFilter}
              onChange={(e) => setInstrumentFilter(e.target.value)}
            >
              <option value="">All instruments</option>
              {instruments.map((inst) => (
                <option key={inst._id} value={inst._id}>
                  {inst.name}
                </option>
              ))}
            </select>

            <select
              className="select"
              aria-label="Filter teachers by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="active">Active only</option>
              <option value="inactive">Inactive only</option>
            </select>
          </div>
          <Badge tone="neutral">{teachers.length} teacher(s)</Badge>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Teacher</th>
                <th>Contact</th>
                <th>Instruments</th>
                <th>Availability</th>
                <th>Daily Limit</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {teachers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="table-empty">
                    No teachers match the current filter.
                  </td>
                </tr>
              ) : (
                teachers.map((teacher) => (
                  <tr key={teacher._id}>
                    <td>
                      <strong>{teacher.name}</strong>
                      {teacher.specialization && (
                        <div className="detail-row-sub">{teacher.specialization}</div>
                      )}
                    </td>
                    <td>
                      <div>{teacher.email}</div>
                      <div className="detail-row-sub mono">{teacher.phone}</div>
                    </td>
                    <td>
                      <div className="tag-list">
                        {(teacher.instruments || []).map((inst) => (
                          <Badge key={inst._id} tone="info">
                            {inst.name}
                          </Badge>
                        ))}
                      </div>
                    </td>
                    <td>
                      <div className="detail-row-sub" style={{ color: 'var(--color-text)' }}>
                        {(teacher.workingDays || []).map((d) => dayMap.get(d)).join(', ') || '—'}
                      </div>
                      <div className="detail-row-sub">
                        {teacher.availabilitySlots?.length
                          ? `${teacher.availabilitySlots.length} evening slot(s) configured`
                          : 'No specific slots yet'}
                      </div>
                    </td>
                    <td>
                      {teacher.maxBatchesPerDay} batches
                      <div className="detail-row-sub">Max {teacher.maxStudentsPerDay} students/day</div>
                    </td>
                    <td>
                      <Badge tone={teacher.isActive ? 'success' : 'neutral'}>
                        {teacher.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td>
                      <div className="row-actions">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditModal(teacher)}
                          aria-label={`Edit ${teacher.name}`}
                          title="Edit"
                        >
                          <Pencil size={14} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => promptStatusToggle(teacher)}
                          aria-label={`${teacher.isActive ? 'Deactivate' : 'Activate'} ${teacher.name}`}
                          title={teacher.isActive ? 'Deactivate' : 'Activate'}
                        >
                          <Power size={14} />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={modalOpen}
        onClose={saving ? undefined : () => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add New Teacher'}
        subtitle="Creates a secure Teacher Portal account and profile in MongoDB."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="teacher-form" variant="primary" disabled={saving}>
              {saving ? (
                <>
                  <Spinner size="sm" light label="Saving" />
                  <span>Saving…</span>
                </>
              ) : editing ? (
                'Save changes'
              ) : (
                'Add teacher'
              )}
            </Button>
          </>
        }
      >
        <form id="teacher-form" onSubmit={handleSave} className="stack-md" noValidate>
          {formError && <Alert tone="error">{formError}</Alert>}

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="teacher-name" className="field-label">
                Full name *
              </label>
              <input
                id="teacher-name"
                type="text"
                className="input"
                placeholder="e.g. Aarav Menon"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                disabled={saving}
              />
              {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
            </div>

            <div className="field">
              <label htmlFor="teacher-phone" className="field-label">
                Phone number *
              </label>
              <input
                id="teacher-phone"
                type="tel"
                className="input"
                placeholder="+919876543210"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                disabled={saving}
              />
              {fieldErrors.phone && <span className="field-error">{fieldErrors.phone}</span>}
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="teacher-email" className="field-label">
                Email address *
              </label>
              <input
                id="teacher-email"
                type="email"
                className="input"
                placeholder="teacher@studioflow.local"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                disabled={saving}
              />
              {fieldErrors.email && <span className="field-error">{fieldErrors.email}</span>}
            </div>

            {!editing && (
              <div className="field">
                <label htmlFor="teacher-password" className="field-label">
                  Initial password *
                </label>
                <input
                  id="teacher-password"
                  type="password"
                  className="input"
                  placeholder="Min 8 chars, letter & number"
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  disabled={saving}
                />
                {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
              </div>
            )}

            {editing && (
              <div className="field">
                <label htmlFor="teacher-exp" className="field-label">
                  Experience (years)
                </label>
                <input
                  id="teacher-exp"
                  type="number"
                  min="0"
                  max="60"
                  className="input"
                  value={form.experienceYears}
                  onChange={(e) => setForm((f) => ({ ...f, experienceYears: e.target.value }))}
                  disabled={saving}
                />
              </div>
            )}
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="teacher-spec" className="field-label">
                Specialization
              </label>
              <input
                id="teacher-spec"
                type="text"
                className="input"
                placeholder="e.g. Classical Piano & Sight Reading"
                value={form.specialization}
                onChange={(e) => setForm((f) => ({ ...f, specialization: e.target.value }))}
                disabled={saving}
              />
            </div>

            {!editing && (
              <div className="field">
                <label htmlFor="teacher-exp-new" className="field-label">
                  Experience (years)
                </label>
                <input
                  id="teacher-exp-new"
                  type="number"
                  min="0"
                  max="60"
                  className="input"
                  value={form.experienceYears}
                  onChange={(e) => setForm((f) => ({ ...f, experienceYears: e.target.value }))}
                  disabled={saving}
                />
              </div>
            )}
          </div>

          <div className="field">
            <span className="field-label">Assigned instruments *</span>
            <div className="checkbox-grid">
              {instruments.map((inst) => {
                const selected = form.instruments.includes(inst._id);
                return (
                  <label
                    key={inst._id}
                    className={`check-chip ${selected ? 'selected' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleInstrument(inst._id)}
                      disabled={saving}
                    />
                    <span>
                      {inst.name}
                      {!inst.isActive ? ' (inactive)' : ''}
                    </span>
                  </label>
                );
              })}
            </div>
            {fieldErrors.instruments && (
              <span className="field-error">{fieldErrors.instruments}</span>
            )}
          </div>

          <div className="field">
            <span className="field-label">Working days *</span>
            <div className="checkbox-grid">
              {DAY_OPTIONS.map((day) => {
                const selected = form.workingDays.includes(day.value);
                return (
                  <label key={day.value} className={`check-chip ${selected ? 'selected' : ''}`}>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleWorkingDay(day.value)}
                      disabled={saving}
                    />
                    <span>{day.short}</span>
                  </label>
                );
              })}
            </div>
            {fieldErrors.workingDays && (
              <span className="field-error">{fieldErrors.workingDays}</span>
            )}
          </div>

          <div className="field">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
              <span className="field-label">Weekly evening availability slots (3:00 PM – 9:00 PM)</span>
              <Button variant="secondary" size="sm" onClick={addAvailabilitySlot} disabled={saving}>
                <Plus size={13} />
                <span>Add slot</span>
              </Button>
            </div>
            {form.availabilitySlots.length === 0 ? (
              <span className="field-hint">
                No specific slots added yet. Add recurring evening windows to guide batch
                allocation.
              </span>
            ) : (
              <div className="slot-editor">
                {form.availabilitySlots.map((slot, index) => (
                  <div className="slot-row" key={`${slot.dayOfWeek}-${slot.startMinutes}-${index}`}>
                    <select
                      className="select"
                      aria-label={`Slot ${index + 1} day`}
                      value={slot.dayOfWeek}
                      onChange={(e) => updateSlot(index, 'dayOfWeek', e.target.value)}
                      disabled={saving}
                    >
                      {DAY_OPTIONS.map((d) => (
                        <option key={d.value} value={d.value}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                    <select
                      className="select"
                      aria-label={`Slot ${index + 1} start time`}
                      value={slot.startMinutes}
                      onChange={(e) => updateSlot(index, 'startMinutes', e.target.value)}
                      disabled={saving}
                    >
                      {START_TIME_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <select
                      className="select"
                      aria-label={`Slot ${index + 1} end time`}
                      value={slot.endMinutes}
                      onChange={(e) => updateSlot(index, 'endMinutes', e.target.value)}
                      disabled={saving}
                    >
                      {END_TIME_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeSlot(index)}
                      aria-label={`Remove slot ${index + 1}`}
                      disabled={saving}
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

          <div className="field">
            <label htmlFor="teacher-bio" className="field-label">
              Bio / Notes
            </label>
            <textarea
              id="teacher-bio"
              className="textarea"
              placeholder="Optional teaching background or studio notes…"
              value={form.bio}
              onChange={(e) => setForm((f) => ({ ...f, bio: e.target.value }))}
              disabled={saving}
            />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel || 'Confirm'}
        tone={confirmState?.tone || 'danger'}
        loading={confirmLoading}
        error={confirmError}
        onConfirm={handleConfirm}
        onCancel={() => {
          setConfirmState(null);
          setConfirmError('');
        }}
      />
    </div>
  );
}
