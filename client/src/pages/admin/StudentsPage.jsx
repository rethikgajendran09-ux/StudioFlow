import { useEffect, useState } from 'react';
import { CalendarClock, Pencil, Plus, Power, Search } from 'lucide-react';
import {
  getStudentAvailabilityAdmin,
  saveStudentAvailabilityAdmin,
} from '../../api/studentAvailabilityApi';
import {
  createStudent,
  listStudents,
  toggleStudentStatus,
  updateStudent,
} from '../../api/studentsApi';
import { AvailabilityEditor } from '../../components/schedule/AvailabilityEditor';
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

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  password: '',
  guardianName: '',
  guardianPhone: '',
  dateOfBirth: '',
  address: '',
  notes: '',
};

function toDateInputValue(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

export function StudentsPage() {
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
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

  const [availStudent, setAvailStudent] = useState(null);
  const [availLoading, setAvailLoading] = useState(false);
  const [availSaving, setAvailSaving] = useState(false);
  const [availError, setAvailError] = useState('');
  const [availFieldErrors, setAvailFieldErrors] = useState({});
  const [availForm, setAvailForm] = useState({
    preferredDays: [1, 2, 3, 4, 5, 6],
    availabilitySlots: [],
    notes: '',
  });

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      listStudents({ search: search.trim(), status: statusFilter })
        .then((rows) => {
          if (active) setStudents(rows);
        })
        .catch((err) => {
          if (active) {
            setBanner({ tone: 'error', text: getApiErrorMessage(err, 'Failed to load students.') });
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
  }, [search, statusFilter, reloadTick]);

  function openCreateModal() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setFieldErrors({});
    setModalOpen(true);
  }

  function openEditModal(student) {
    setEditing(student);
    setForm({
      name: student.name || '',
      email: student.email || '',
      phone: student.phone || '',
      password: '',
      guardianName: student.guardianName || '',
      guardianPhone: student.guardianPhone || '',
      dateOfBirth: toDateInputValue(student.dateOfBirth),
      address: student.address || '',
      notes: student.notes || '',
    });
    setFormError('');
    setFieldErrors({});
    setModalOpen(true);
  }

  async function handleSave(event) {
    event.preventDefault();
    setFormError('');
    setFieldErrors({});

    const clientErrors = {};
    if (!form.name.trim()) clientErrors.name = 'Student name is required.';
    if (!form.email.trim()) clientErrors.email = 'Email address is required.';
    if (!form.phone.trim()) clientErrors.phone = 'Phone number is required.';
    if (!editing && !form.password) clientErrors.password = 'Initial password is required.';
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      guardianName: form.guardianName.trim(),
      guardianPhone: editing
        ? form.guardianPhone.trim() || null
        : form.guardianPhone.trim() || undefined,
      dateOfBirth: form.dateOfBirth || null,
      address: form.address.trim(),
      notes: form.notes.trim(),
    };
    if (!editing) {
      payload.password = form.password;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateStudent(editing._id, payload);
        setBanner({ tone: 'success', text: `Updated student "${payload.name}".` });
      } else {
        await createStudent(payload);
        setBanner({ tone: 'success', text: `Added student "${payload.name}".` });
      }
      setModalOpen(false);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Unable to save student.'));
      setFieldErrors(getApiFieldErrors(err));
    } finally {
      setSaving(false);
    }
  }

  function promptStatusToggle(student) {
    setConfirmError('');
    setConfirmState({
      student,
      nextActive: !student.isActive,
      title: student.isActive ? 'Deactivate student?' : 'Activate student?',
      message: student.isActive
        ? `Deactivating "${student.name}" will immediately revoke their Student Portal sign-in access while keeping their profile history.`
        : `Reactivate "${student.name}" and restore their Student Portal access?`,
      confirmLabel: student.isActive ? 'Deactivate' : 'Activate',
      tone: student.isActive ? 'danger' : 'primary',
    });
  }

  async function handleConfirm() {
    if (!confirmState) return;
    setConfirmLoading(true);
    setConfirmError('');
    try {
      await toggleStudentStatus(confirmState.student._id, confirmState.nextActive);
      setBanner({
        tone: 'success',
        text: `"${confirmState.student.name}" is now ${confirmState.nextActive ? 'active' : 'inactive'}.`,
      });
      setConfirmState(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setConfirmError(getApiErrorMessage(err, 'Could not update student status.'));
    } finally {
      setConfirmLoading(false);
    }
  }

  async function openAvailabilityModal(student) {
    setAvailStudent(student);
    setAvailLoading(true);
    setAvailError('');
    setAvailFieldErrors({});
    try {
      const data = await getStudentAvailabilityAdmin(student._id);
      setAvailForm({
        preferredDays: data.preferredDays || [1, 2, 3, 4, 5, 6],
        availabilitySlots: data.availabilitySlots || [],
        notes: data.notes || '',
      });
    } catch (err) {
      setAvailError(getApiErrorMessage(err, 'Failed to load student availability.'));
    } finally {
      setAvailLoading(false);
    }
  }

  async function handleSaveAvailability(event) {
    event.preventDefault();
    if (!availStudent) return;
    setAvailError('');
    setAvailFieldErrors({});
    if (availForm.preferredDays.length === 0) {
      setAvailFieldErrors({ preferredDays: 'Select at least one preferred day.' });
      return;
    }

    setAvailSaving(true);
    try {
      await saveStudentAvailabilityAdmin(availStudent._id, availForm);
      setBanner({
        tone: 'success',
        text: `Saved weekly availability for "${availStudent.name}".`,
      });
      setAvailStudent(null);
    } catch (err) {
      setAvailError(getApiErrorMessage(err, 'Unable to save student availability.'));
      setAvailFieldErrors(getApiFieldErrors(err));
    } finally {
      setAvailSaving(false);
    }
  }

  if (loading) return <PageLoader message="Loading students…" />;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>Students</h1>
          <p>
            Manage student accounts, contact details, and parent/guardian contacts.
          </p>
        </div>
        <Button variant="primary" onClick={openCreateModal}>
          <Plus size={16} />
          <span>Add Student</span>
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
                placeholder="Search student or guardian…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="select"
              aria-label="Filter students by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="active">Active only</option>
              <option value="inactive">Inactive only</option>
            </select>
          </div>
          <Badge tone="neutral">{students.length} student(s)</Badge>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Student</th>
                <th>Contact</th>
                <th>Parent / Guardian</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {students.length === 0 ? (
                <tr>
                  <td colSpan={5} className="table-empty">
                    No students registered yet. Click &ldquo;Add Student&rdquo; to register your
                    first student.
                  </td>
                </tr>
              ) : (
                students.map((student) => (
                  <tr key={student._id}>
                    <td>
                      <strong>{student.name}</strong>
                      {student.dateOfBirth && (
                        <div className="detail-row-sub">
                          DOB: {toDateInputValue(student.dateOfBirth)}
                        </div>
                      )}
                    </td>
                    <td>
                      <div>{student.email}</div>
                      <div className="detail-row-sub mono">{student.phone}</div>
                    </td>
                    <td>
                      {student.guardianName || student.guardianPhone ? (
                        <>
                          <div>{student.guardianName || '—'}</div>
                          <div className="detail-row-sub mono">
                            {student.guardianPhone || 'No phone'}
                          </div>
                        </>
                      ) : (
                        <span className="text-muted">Not specified</span>
                      )}
                    </td>
                    <td>
                      <Badge tone={student.isActive ? 'success' : 'neutral'}>
                        {student.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td>
                      <div className="row-actions">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openAvailabilityModal(student)}
                          aria-label={`Manage availability for ${student.name}`}
                          title="Weekly availability"
                        >
                          <CalendarClock size={14} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditModal(student)}
                          aria-label={`Edit ${student.name}`}
                          title="Edit"
                        >
                          <Pencil size={14} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => promptStatusToggle(student)}
                          aria-label={`${student.isActive ? 'Deactivate' : 'Activate'} ${student.name}`}
                          title={student.isActive ? 'Deactivate' : 'Activate'}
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
        title={editing ? `Edit ${editing.name}` : 'Add New Student'}
        subtitle="Creates a Student Portal account with optional parent/guardian contact info."
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="student-form" variant="primary" disabled={saving}>
              {saving ? (
                <>
                  <Spinner size="sm" light label="Saving" />
                  <span>Saving…</span>
                </>
              ) : editing ? (
                'Save changes'
              ) : (
                'Add student'
              )}
            </Button>
          </>
        }
      >
        <form id="student-form" onSubmit={handleSave} className="stack-md" noValidate>
          {formError && <Alert tone="error">{formError}</Alert>}

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="student-name" className="field-label">
                Full name *
              </label>
              <input
                id="student-name"
                type="text"
                className="input"
                placeholder="e.g. Riya Verma"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                disabled={saving}
              />
              {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
            </div>

            <div className="field">
              <label htmlFor="student-phone" className="field-label">
                Phone number *
              </label>
              <input
                id="student-phone"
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
              <label htmlFor="student-email" className="field-label">
                Email address *
              </label>
              <input
                id="student-email"
                type="email"
                className="input"
                placeholder="student@example.com"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                disabled={saving}
              />
              {fieldErrors.email && <span className="field-error">{fieldErrors.email}</span>}
            </div>

            {!editing ? (
              <div className="field">
                <label htmlFor="student-password" className="field-label">
                  Initial password *
                </label>
                <input
                  id="student-password"
                  type="password"
                  className="input"
                  placeholder="Min 8 chars, letter & number"
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  disabled={saving}
                />
                {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
              </div>
            ) : (
              <div className="field">
                <label htmlFor="student-dob" className="field-label">
                  Date of birth
                </label>
                <input
                  id="student-dob"
                  type="date"
                  className="input"
                  value={form.dateOfBirth}
                  onChange={(e) => setForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
                  disabled={saving}
                />
                {fieldErrors.dateOfBirth && (
                  <span className="field-error">{fieldErrors.dateOfBirth}</span>
                )}
              </div>
            )}
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="guardian-name" className="field-label">
                Parent / Guardian name
              </label>
              <input
                id="guardian-name"
                type="text"
                className="input"
                placeholder="Optional (for minors)"
                value={form.guardianName}
                onChange={(e) => setForm((f) => ({ ...f, guardianName: e.target.value }))}
                disabled={saving}
              />
            </div>

            <div className="field">
              <label htmlFor="guardian-phone" className="field-label">
                Parent / Guardian phone
              </label>
              <input
                id="guardian-phone"
                type="tel"
                className="input"
                placeholder="+919876543210"
                value={form.guardianPhone}
                onChange={(e) => setForm((f) => ({ ...f, guardianPhone: e.target.value }))}
                disabled={saving}
              />
              {fieldErrors.guardianPhone && (
                <span className="field-error">{fieldErrors.guardianPhone}</span>
              )}
            </div>
          </div>

          {!editing && (
            <div className="field">
              <label htmlFor="student-dob-new" className="field-label">
                Date of birth
              </label>
              <input
                id="student-dob-new"
                type="date"
                className="input"
                value={form.dateOfBirth}
                onChange={(e) => setForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
                disabled={saving}
              />
              {fieldErrors.dateOfBirth && (
                <span className="field-error">{fieldErrors.dateOfBirth}</span>
              )}
            </div>
          )}

          <div className="field">
            <label htmlFor="student-address" className="field-label">
              Address
            </label>
            <input
              id="student-address"
              type="text"
              className="input"
              placeholder="Optional residential address"
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              disabled={saving}
            />
          </div>

          <div className="field">
            <label htmlFor="student-notes" className="field-label">
              Notes
            </label>
            <textarea
              id="student-notes"
              className="textarea"
              placeholder="Optional notes (experience level, preferences, etc.)…"
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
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

      <Modal
        open={Boolean(availStudent)}
        onClose={availSaving ? undefined : () => setAvailStudent(null)}
        title={availStudent ? `Availability — ${availStudent.name}` : 'Student Availability'}
        subtitle="Batch scheduling strictly validates against these preferred days and evening slots."
        size="lg"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setAvailStudent(null)}
              disabled={availSaving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="student-availability-form"
              variant="primary"
              disabled={availSaving || availLoading}
            >
              {availSaving ? (
                <>
                  <Spinner size="sm" light label="Saving" />
                  <span>Saving…</span>
                </>
              ) : (
                'Save availability'
              )}
            </Button>
          </>
        }
      >
        {availLoading ? (
          <div style={{ padding: '2rem', display: 'flex', justifyContent: 'center' }}>
            <Spinner label="Loading availability" />
          </div>
        ) : (
          <form
            id="student-availability-form"
            onSubmit={handleSaveAvailability}
            className="stack-md"
            noValidate
          >
            {availError && <Alert tone="error">{availError}</Alert>}
            <AvailabilityEditor
              preferredDays={availForm.preferredDays}
              availabilitySlots={availForm.availabilitySlots}
              notes={availForm.notes}
              disabled={availSaving}
              fieldErrors={availFieldErrors}
              onChangeDays={(preferredDays) =>
                setAvailForm((prev) => ({ ...prev, preferredDays }))
              }
              onChangeSlots={(availabilitySlots) =>
                setAvailForm((prev) => ({ ...prev, availabilitySlots }))
              }
              onChangeNotes={(notes) => setAvailForm((prev) => ({ ...prev, notes }))}
            />
          </form>
        )}
      </Modal>
    </div>
  );
}

