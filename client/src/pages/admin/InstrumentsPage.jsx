import { useEffect, useState } from 'react';
import { Pencil, Plus, Power, Search, Trash2 } from 'lucide-react';
import {
  createInstrument,
  deleteInstrument,
  listInstruments,
  toggleInstrumentStatus,
  updateInstrument,
} from '../../api/instrumentsApi';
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
import { formatCurrencyINR } from '../../utils/time';

const EMPTY_FORM = {
  name: '',
  description: '',
  defaultMonthlyFee: '',
  defaultDurationMinutes: '60',
  classesPerMonth: '8',
};

export function InstrumentsPage() {
  const [instruments, setInstruments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [reloadTick, setReloadTick] = useState(0);

  const [banner, setBanner] = useState(null); // { tone, text }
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
    const timer = setTimeout(() => {
      listInstruments({ search: search.trim(), status: statusFilter })
        .then((rows) => {
          if (active) setInstruments(rows);
        })
        .catch((err) => {
          if (active) {
            setBanner({ tone: 'error', text: getApiErrorMessage(err, 'Failed to load instruments.') });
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

  function openEditModal(instrument) {
    setEditing(instrument);
    setForm({
      name: instrument.name || '',
      description: instrument.description || '',
      defaultMonthlyFee: String(instrument.defaultMonthlyFee ?? ''),
      defaultDurationMinutes: String(instrument.defaultDurationMinutes ?? 60),
      classesPerMonth: String(instrument.classesPerMonth ?? 8),
    });
    setFormError('');
    setFieldErrors({});
    setModalOpen(true);
  }

  async function handleSave(event) {
    event.preventDefault();
    setFormError('');
    setFieldErrors({});

    if (!form.name.trim()) {
      setFieldErrors({ name: 'Instrument name is required.' });
      return;
    }
    if (form.defaultMonthlyFee === '' || Number(form.defaultMonthlyFee) < 0) {
      setFieldErrors({ defaultMonthlyFee: 'Enter a valid non-negative monthly fee.' });
      return;
    }

    const payload = {
      name: form.name.trim(),
      description: form.description.trim(),
      defaultMonthlyFee: Number(form.defaultMonthlyFee),
      defaultDurationMinutes: Number(form.defaultDurationMinutes),
      classesPerMonth: Number(form.classesPerMonth),
    };

    setSaving(true);
    try {
      if (editing) {
        await updateInstrument(editing._id, payload);
        setBanner({ tone: 'success', text: `Updated instrument "${payload.name}".` });
      } else {
        await createInstrument(payload);
        setBanner({ tone: 'success', text: `Added instrument "${payload.name}".` });
      }
      setModalOpen(false);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Unable to save instrument.'));
      setFieldErrors(getApiFieldErrors(err));
    } finally {
      setSaving(false);
    }
  }

  function promptStatusToggle(instrument) {
    setConfirmError('');
    setConfirmState({
      kind: 'status',
      instrument,
      nextActive: !instrument.isActive,
      title: instrument.isActive ? 'Deactivate instrument?' : 'Activate instrument?',
      message: instrument.isActive
        ? `"${instrument.name}" will be marked inactive and hidden from new offerings while preserving existing records.`
        : `"${instrument.name}" will become active again across StudioFlow.`,
      confirmLabel: instrument.isActive ? 'Deactivate' : 'Activate',
      tone: instrument.isActive ? 'danger' : 'primary',
    });
  }

  function promptDelete(instrument) {
    setConfirmError('');
    setConfirmState({
      kind: 'delete',
      instrument,
      title: 'Delete instrument?',
      message: `Permanently delete "${instrument.name}"? Deletion is blocked automatically if any teachers, students, or classes reference it.`,
      confirmLabel: 'Delete',
      tone: 'danger',
    });
  }

  async function handleConfirm() {
    if (!confirmState) return;
    setConfirmLoading(true);
    setConfirmError('');
    try {
      if (confirmState.kind === 'status') {
        await toggleInstrumentStatus(confirmState.instrument._id, confirmState.nextActive);
        setBanner({
          tone: 'success',
          text: `"${confirmState.instrument.name}" is now ${confirmState.nextActive ? 'active' : 'inactive'}.`,
        });
      } else {
        await deleteInstrument(confirmState.instrument._id);
        setBanner({
          tone: 'success',
          text: `Deleted instrument "${confirmState.instrument.name}".`,
        });
      }
      setConfirmState(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setConfirmError(getApiErrorMessage(err, 'Action could not be completed.'));
    } finally {
      setConfirmLoading(false);
    }
  }

  if (loading) return <PageLoader message="Loading instruments…" />;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>Instruments</h1>
          <p>Add, edit, toggle status, or safely delete instruments offered by StudioFlow.</p>
        </div>
        <Button variant="primary" onClick={openCreateModal}>
          <Plus size={16} />
          <span>Add Instrument</span>
        </Button>
      </div>

      {banner && (
        <Alert tone={banner.tone}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'center' }}>
            <span>{banner.text}</span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setBanner(null)}
            >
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
                placeholder="Search instruments…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="select"
              aria-label="Filter instruments by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="active">Active only</option>
              <option value="inactive">Inactive only</option>
            </select>
          </div>
          <Badge tone="neutral">{instruments.length} instrument(s)</Badge>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Instrument</th>
                <th>Monthly Fee</th>
                <th>Duration</th>
                <th>Classes / Mo</th>
                <th>Teachers</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {instruments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="table-empty">
                    No instruments match the current filter.
                  </td>
                </tr>
              ) : (
                instruments.map((inst) => (
                  <tr key={inst._id}>
                    <td>
                      <strong>{inst.name}</strong>
                      {inst.description && (
                        <div className="detail-row-sub">{inst.description}</div>
                      )}
                    </td>
                    <td>{formatCurrencyINR(inst.defaultMonthlyFee)}</td>
                    <td>{inst.defaultDurationMinutes} min</td>
                    <td>{inst.classesPerMonth}</td>
                    <td>
                      <Badge tone={inst.teacherCount > 0 ? 'info' : 'neutral'}>
                        {inst.teacherCount} teacher(s)
                      </Badge>
                    </td>
                    <td>
                      <Badge tone={inst.isActive ? 'success' : 'neutral'}>
                        {inst.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td>
                      <div className="row-actions">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditModal(inst)}
                          aria-label={`Edit ${inst.name}`}
                          title="Edit"
                        >
                          <Pencil size={14} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => promptStatusToggle(inst)}
                          aria-label={`${inst.isActive ? 'Deactivate' : 'Activate'} ${inst.name}`}
                          title={inst.isActive ? 'Deactivate' : 'Activate'}
                        >
                          <Power size={14} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => promptDelete(inst)}
                          aria-label={`Delete ${inst.name}`}
                          title="Delete"
                          style={{ color: 'var(--color-danger)' }}
                        >
                          <Trash2 size={14} />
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
        title={editing ? `Edit ${editing.name}` : 'Add New Instrument'}
        subtitle="Changes are saved directly to MongoDB Atlas."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="instrument-form" variant="primary" disabled={saving}>
              {saving ? (
                <>
                  <Spinner size="sm" light label="Saving" />
                  <span>Saving…</span>
                </>
              ) : editing ? (
                'Save changes'
              ) : (
                'Add instrument'
              )}
            </Button>
          </>
        }
      >
        <form id="instrument-form" onSubmit={handleSave} className="stack-md" noValidate>
          {formError && <Alert tone="error">{formError}</Alert>}

          <div className="field">
            <label htmlFor="inst-name" className="field-label">
              Instrument name *
            </label>
            <input
              id="inst-name"
              type="text"
              className="input"
              placeholder="e.g. Flute"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              disabled={saving}
            />
            {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
          </div>

          <div className="field">
            <label htmlFor="inst-desc" className="field-label">
              Description
            </label>
            <textarea
              id="inst-desc"
              className="textarea"
              placeholder="Brief overview of what is taught…"
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              disabled={saving}
            />
            {fieldErrors.description && (
              <span className="field-error">{fieldErrors.description}</span>
            )}
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="inst-fee" className="field-label">
                Default monthly fee (INR) *
              </label>
              <input
                id="inst-fee"
                type="number"
                min="0"
                step="1"
                className="input"
                placeholder="2500"
                value={form.defaultMonthlyFee}
                onChange={(e) => setForm((f) => ({ ...f, defaultMonthlyFee: e.target.value }))}
                disabled={saving}
              />
              {fieldErrors.defaultMonthlyFee && (
                <span className="field-error">{fieldErrors.defaultMonthlyFee}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="inst-duration" className="field-label">
                Session duration (minutes)
              </label>
              <input
                id="inst-duration"
                type="number"
                min="30"
                max="180"
                step="15"
                className="input"
                value={form.defaultDurationMinutes}
                onChange={(e) =>
                  setForm((f) => ({ ...f, defaultDurationMinutes: e.target.value }))
                }
                disabled={saving}
              />
              {fieldErrors.defaultDurationMinutes && (
                <span className="field-error">{fieldErrors.defaultDurationMinutes}</span>
              )}
            </div>
          </div>

          <div className="field">
            <label htmlFor="inst-classes" className="field-label">
              Regular classes per month
            </label>
            <input
              id="inst-classes"
              type="number"
              min="1"
              max="31"
              className="input"
              value={form.classesPerMonth}
              onChange={(e) => setForm((f) => ({ ...f, classesPerMonth: e.target.value }))}
              disabled={saving}
            />
            <span className="field-hint">StudioFlow standard is 8 regular classes per month.</span>
            {fieldErrors.classesPerMonth && (
              <span className="field-error">{fieldErrors.classesPerMonth}</span>
            )}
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

