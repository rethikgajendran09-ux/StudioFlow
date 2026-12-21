import { useEffect, useState } from 'react';
import { Pencil, Plus, Power, Search } from 'lucide-react';
import { listInstruments } from '../../api/instrumentsApi';
import { createRoom, listRooms, toggleRoomStatus, updateRoom } from '../../api/roomsApi';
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
import { EVENING_TIME_OPTIONS, minutesToTime12 } from '../../utils/time';

const EMPTY_FORM = {
  name: '',
  code: '',
  capacity: '2',
  floor: '',
  operatingStartMinutes: '900',
  operatingEndMinutes: '1260',
  supportedInstruments: [],
  notes: '',
};

const START_OPTIONS = EVENING_TIME_OPTIONS.slice(0, -2); // 3:00 PM .. 8:00 PM
const END_OPTIONS = EVENING_TIME_OPTIONS.slice(2); // 4:00 PM .. 9:00 PM

export function RoomsPage() {
  const [rooms, setRooms] = useState([]);
  const [instruments, setInstruments] = useState([]);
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

  useEffect(() => {
    let active = true;
    listInstruments({ status: 'all' })
      .then((rows) => {
        if (active) setInstruments(rows);
      })
      .catch(() => {
        // Optional helper list; room CRUD still reports its own errors
      });
    return () => {
      active = false;
    };
  }, [reloadTick]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      listRooms({ search: search.trim(), status: statusFilter })
        .then((rows) => {
          if (active) setRooms(rows);
        })
        .catch((err) => {
          if (active) {
            setBanner({ tone: 'error', text: getApiErrorMessage(err, 'Failed to load rooms.') });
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

  function openEditModal(room) {
    setEditing(room);
    setForm({
      name: room.name || '',
      code: room.code || '',
      capacity: String(room.capacity ?? 2),
      floor: room.floor || '',
      operatingStartMinutes: String(room.operatingStartMinutes ?? 900),
      operatingEndMinutes: String(room.operatingEndMinutes ?? 1260),
      supportedInstruments: (room.supportedInstruments || []).map((i) => i._id),
      notes: room.notes || '',
    });
    setFormError('');
    setFieldErrors({});
    setModalOpen(true);
  }

  function toggleSupportedInstrument(instId) {
    setForm((prev) => {
      const exists = prev.supportedInstruments.includes(instId);
      return {
        ...prev,
        supportedInstruments: exists
          ? prev.supportedInstruments.filter((id) => id !== instId)
          : [...prev.supportedInstruments, instId],
      };
    });
  }

  async function handleSave(event) {
    event.preventDefault();
    setFormError('');
    setFieldErrors({});

    const clientErrors = {};
    const cap = Number(form.capacity);
    if (!form.name.trim()) clientErrors.name = 'Room name is required.';
    if (!form.code.trim()) clientErrors.code = 'Room code is required.';
    if (!Number.isInteger(cap) || cap < 1 || cap > 2) {
      clientErrors.capacity = 'Capacity must be 1 or 2 students (max batch limit).';
    }
    if (Number(form.operatingEndMinutes) <= Number(form.operatingStartMinutes)) {
      clientErrors.operatingEndMinutes = 'Closing time must be after opening time.';
    }
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    const payload = {
      name: form.name.trim(),
      code: form.code.trim().toUpperCase(),
      capacity: cap,
      floor: form.floor.trim(),
      operatingStartMinutes: Number(form.operatingStartMinutes),
      operatingEndMinutes: Number(form.operatingEndMinutes),
      supportedInstruments: form.supportedInstruments,
      notes: form.notes.trim(),
    };

    setSaving(true);
    try {
      if (editing) {
        await updateRoom(editing._id, payload);
        setBanner({ tone: 'success', text: `Updated room "${payload.name}".` });
      } else {
        await createRoom(payload);
        setBanner({ tone: 'success', text: `Added room "${payload.name}" (${payload.code}).` });
      }
      setModalOpen(false);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setFormError(getApiErrorMessage(err, 'Unable to save room.'));
      setFieldErrors(getApiFieldErrors(err));
    } finally {
      setSaving(false);
    }
  }

  function promptStatusToggle(room) {
    setConfirmError('');
    setConfirmState({
      room,
      nextActive: !room.isActive,
      title: room.isActive ? 'Deactivate room?' : 'Activate room?',
      message: room.isActive
        ? `Deactivating "${room.name}" (${room.code}) marks it unavailable for new batch allocations.`
        : `Reactivate "${room.name}" (${room.code}) for studio classes?`,
      confirmLabel: room.isActive ? 'Deactivate' : 'Activate',
      tone: room.isActive ? 'danger' : 'primary',
    });
  }

  async function handleConfirm() {
    if (!confirmState) return;
    setConfirmLoading(true);
    setConfirmError('');
    try {
      await toggleRoomStatus(confirmState.room._id, confirmState.nextActive);
      setBanner({
        tone: 'success',
        text: `"${confirmState.room.name}" is now ${confirmState.nextActive ? 'active' : 'inactive'}.`,
      });
      setConfirmState(null);
      setReloadTick((t) => t + 1);
    } catch (err) {
      setConfirmError(getApiErrorMessage(err, 'Could not update room status.'));
    } finally {
      setConfirmLoading(false);
    }
  }

  if (loading) return <PageLoader message="Loading studio rooms…" />;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>Rooms</h1>
          <p>
            Manage independent music rooms with a strict maximum batch capacity of 2 students and
            evening hours within 3:00 PM – 9:00 PM.
          </p>
        </div>
        <Button variant="primary" onClick={openCreateModal}>
          <Plus size={16} />
          <span>Add Room</span>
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
                placeholder="Search room name, code, floor…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select
              className="select"
              aria-label="Filter rooms by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="active">Active only</option>
              <option value="inactive">Inactive only</option>
            </select>
          </div>
          <Badge tone="neutral">{rooms.length} room(s)</Badge>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code</th>
                <th>Room</th>
                <th>Capacity</th>
                <th>Operating Hours</th>
                <th>Supported Instruments</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rooms.length === 0 ? (
                <tr>
                  <td colSpan={7} className="table-empty">
                    No rooms match the current filter.
                  </td>
                </tr>
              ) : (
                rooms.map((room) => (
                  <tr key={room._id}>
                    <td className="mono">
                      <strong>{room.code}</strong>
                    </td>
                    <td>
                      <strong>{room.name}</strong>
                      {(room.floor || room.notes) && (
                        <div className="detail-row-sub">
                          {[room.floor, room.notes].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </td>
                    <td>
                      <Badge tone="accent">{room.capacity} max</Badge>
                    </td>
                    <td>
                      {minutesToTime12(room.operatingStartMinutes)} –{' '}
                      {minutesToTime12(room.operatingEndMinutes)}
                    </td>
                    <td>
                      {room.supportedInstruments?.length ? (
                        <div className="tag-list">
                          {room.supportedInstruments.map((inst) => (
                            <Badge key={inst._id} tone="info">
                              {inst.name}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <span className="text-muted">Any instrument</span>
                      )}
                    </td>
                    <td>
                      <Badge tone={room.isActive ? 'success' : 'neutral'}>
                        {room.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td>
                      <div className="row-actions">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditModal(room)}
                          aria-label={`Edit ${room.name}`}
                          title="Edit"
                        >
                          <Pencil size={14} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => promptStatusToggle(room)}
                          aria-label={`${room.isActive ? 'Deactivate' : 'Activate'} ${room.name}`}
                          title={room.isActive ? 'Deactivate' : 'Activate'}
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
        title={editing ? `Edit ${editing.name}` : 'Add New Room'}
        subtitle="Backend strictly enforces max capacity of 2 students and 3:00 PM – 9:00 PM hours."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="room-form" variant="primary" disabled={saving}>
              {saving ? (
                <>
                  <Spinner size="sm" light label="Saving" />
                  <span>Saving…</span>
                </>
              ) : editing ? (
                'Save changes'
              ) : (
                'Add room'
              )}
            </Button>
          </>
        }
      >
        <form id="room-form" onSubmit={handleSave} className="stack-md" noValidate>
          {formError && <Alert tone="error">{formError}</Alert>}

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="room-name" className="field-label">
                Room name *
              </label>
              <input
                id="room-name"
                type="text"
                className="input"
                placeholder="e.g. Studio Room 6 — Ensemble"
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                disabled={saving}
              />
              {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
            </div>

            <div className="field">
              <label htmlFor="room-code" className="field-label">
                Room code *
              </label>
              <input
                id="room-code"
                type="text"
                className="input mono"
                placeholder="RM-106"
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                disabled={saving}
              />
              {fieldErrors.code && <span className="field-error">{fieldErrors.code}</span>}
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="room-capacity" className="field-label">
                Max batch capacity *
              </label>
              <select
                id="room-capacity"
                className="select"
                value={form.capacity}
                onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value }))}
                disabled={saving}
              >
                <option value="1">1 student (1-on-1)</option>
                <option value="2">2 students (max batch limit)</option>
              </select>
              {fieldErrors.capacity && <span className="field-error">{fieldErrors.capacity}</span>}
            </div>

            <div className="field">
              <label htmlFor="room-floor" className="field-label">
                Floor / Location
              </label>
              <input
                id="room-floor"
                type="text"
                className="input"
                placeholder="e.g. First Floor"
                value={form.floor}
                onChange={(e) => setForm((f) => ({ ...f, floor: e.target.value }))}
                disabled={saving}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="room-start" className="field-label">
                Opens at
              </label>
              <select
                id="room-start"
                className="select"
                value={form.operatingStartMinutes}
                onChange={(e) =>
                  setForm((f) => ({ ...f, operatingStartMinutes: e.target.value }))
                }
                disabled={saving}
              >
                {START_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {fieldErrors.operatingStartMinutes && (
                <span className="field-error">{fieldErrors.operatingStartMinutes}</span>
              )}
            </div>

            <div className="field">
              <label htmlFor="room-end" className="field-label">
                Closes at
              </label>
              <select
                id="room-end"
                className="select"
                value={form.operatingEndMinutes}
                onChange={(e) =>
                  setForm((f) => ({ ...f, operatingEndMinutes: e.target.value }))
                }
                disabled={saving}
              >
                {END_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {fieldErrors.operatingEndMinutes && (
                <span className="field-error">{fieldErrors.operatingEndMinutes}</span>
              )}
            </div>
          </div>

          <div className="field">
            <span className="field-label">Supported instruments (optional)</span>
            <div className="checkbox-grid">
              {instruments.map((inst) => {
                const selected = form.supportedInstruments.includes(inst._id);
                return (
                  <label key={inst._id} className={`check-chip ${selected ? 'selected' : ''}`}>
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleSupportedInstrument(inst._id)}
                      disabled={saving}
                    />
                    <span>{inst.name}</span>
                  </label>
                );
              })}
            </div>
            <span className="field-hint">Leave unselected to allow any instrument in this room.</span>
          </div>

          <div className="field">
            <label htmlFor="room-notes" className="field-label">
              Equipment / Acoustic notes
            </label>
            <textarea
              id="room-notes"
              className="textarea"
              placeholder="Optional room setup notes…"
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
    </div>
  );
}

