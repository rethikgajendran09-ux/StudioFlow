import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckSquare, History, Save } from 'lucide-react';
import {
  getTeacherBatchAttendance,
  listTeacherAttendanceHistory,
  saveTeacherBatchAttendance,
} from '../../api/attendanceApi';
import { listMyTeacherBatches } from '../../api/batchesApi';
import { AttendanceBadge } from '../../components/attendance/AttendanceBadge';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  PageLoader,
  Spinner,
} from '../../components/ui';
import { getApiErrorMessage } from '../../utils/errors';
import {
  formatShortDate,
  getCurrentMonthKeyIst,
  minutesToTime12,
} from '../../utils/time';

const STATUS_OPTIONS = ['present', 'absent', 'late'];

export function TeacherAttendancePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialBatchId = searchParams.get('batchId') || '';

  const [activeTab, setActiveTab] = useState('mark'); // mark | history
  const [batches, setBatches] = useState([]);
  const [selectedBatchId, setSelectedBatchId] = useState(initialBatchId);
  const [batchDetail, setBatchDetail] = useState(null);
  const [draftRows, setDraftRows] = useState({}); // studentId -> { status, notes }

  const [loadingBatches, setLoadingBatches] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState(null);

  // History tab filters
  const [historyMonth, setHistoryMonth] = useState(getCurrentMonthKeyIst());
  const [historyStatus, setHistoryStatus] = useState('all');
  const [historyRecords, setHistoryRecords] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  useEffect(() => {
    let active = true;
    listMyTeacherBatches({ status: 'all' })
      .then((rows) => {
        if (!active) return;
        const sorted = [...rows].sort((a, b) => {
          const d = b.date.localeCompare(a.date);
          return d !== 0 ? d : b.startMinutes - a.startMinutes;
        });
        setBatches(sorted);
        if (!selectedBatchId && sorted.length > 0) {
          const firstScheduled = sorted.find((b) => b.status === 'scheduled') || sorted[0];
          setSelectedBatchId(firstScheduled._id);
        }
      })
      .catch((err) => {
        if (active) {
          setBanner({ tone: 'error', text: getApiErrorMessage(err, 'Failed to load your batches.') });
        }
      })
      .finally(() => {
        if (active) setLoadingBatches(false);
      });
    return () => {
      active = false;
    };
  }, [selectedBatchId]);

  useEffect(() => {
    if (!selectedBatchId || activeTab !== 'mark') return undefined;
    let active = true;
    getTeacherBatchAttendance(selectedBatchId)
      .then((data) => {
        if (!active) return;
        setBatchDetail(data);
        const initialDraft = {};
        for (const row of data.roster || []) {
          initialDraft[row.studentId] = {
            status: row.status || '',
            notes: row.notes || '',
          };
        }
        setDraftRows(initialDraft);
      })
      .catch((err) => {
        if (active) {
          setBatchDetail(null);
          setBanner({
            tone: 'error',
            text: getApiErrorMessage(err, 'Failed to load batch attendance.'),
          });
        }
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });
    return () => {
      active = false;
    };
  }, [selectedBatchId, activeTab]);

  useEffect(() => {
    if (activeTab !== 'history') return undefined;
    let active = true;
    listTeacherAttendanceHistory({
      monthKey: historyMonth || undefined,
      status: historyStatus,
    })
      .then((rows) => {
        if (active) setHistoryRecords(rows);
      })
      .catch((err) => {
        if (active) {
          setBanner({
            tone: 'error',
            text: getApiErrorMessage(err, 'Failed to load attendance history.'),
          });
        }
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, historyMonth, historyStatus]);

  function selectBatch(batchId) {
    setBanner(null);
    setLoadingDetail(true);
    setSelectedBatchId(batchId);
    setSearchParams({ batchId }, { replace: true });
  }

  function updateDraft(studentId, patch) {
    setDraftRows((prev) => ({
      ...prev,
      [studentId]: {
        status: prev[studentId]?.status || '',
        notes: prev[studentId]?.notes || '',
        ...patch,
      },
    }));
  }

  async function handleSaveAll() {
    if (!batchDetail?.canMark) return;
    setBanner(null);

    const records = (batchDetail.roster || [])
      .map((row) => ({
        studentId: row.studentId,
        status: draftRows[row.studentId]?.status || '',
        notes: (draftRows[row.studentId]?.notes || '').trim(),
      }))
      .filter((r) => Boolean(r.status));

    if (records.length === 0) {
      setBanner({
        tone: 'warning',
        text: 'Select Present, Absent, or Late for at least one student before saving.',
      });
      return;
    }

    setSaving(true);
    try {
      const updated = await saveTeacherBatchAttendance(batchDetail.batch._id, records);
      setBatchDetail(updated);
      const nextDraft = {};
      for (const row of updated.roster || []) {
        nextDraft[row.studentId] = {
          status: row.status || '',
          notes: row.notes || '',
        };
      }
      setDraftRows(nextDraft);
      setBanner({
        tone: 'success',
        text: `Attendance saved for ${records.length} student(s).`,
      });
    } catch (err) {
      setBanner({
        tone: 'error',
        text: getApiErrorMessage(err, 'Unable to save attendance.'),
      });
    } finally {
      setSaving(false);
    }
  }

  if (loadingBatches) return <PageLoader message="Loading your batches…" />;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>Attendance</h1>
          <p>Mark attendance for your assigned batches and review your class history.</p>
        </div>
        <div className="tab-bar" role="tablist" aria-label="Attendance tabs">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'mark'}
            className={`tab-btn ${activeTab === 'mark' ? 'active' : ''}`}
            onClick={() => {
              setBanner(null);
              setActiveTab('mark');
            }}
          >
            <CheckSquare size={14} />
            <span>Mark Attendance</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'history'}
            className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`}
            onClick={() => {
              setBanner(null);
              setLoadingHistory(true);
              setActiveTab('history');
            }}
          >
            <History size={14} />
            <span>Attendance History</span>
          </button>
        </div>
      </div>

      {banner && <Alert tone={banner.tone}>{banner.text}</Alert>}

      {activeTab === 'mark' ? (
        batches.length === 0 ? (
          <Card>
            <CardBody>
              <p className="text-muted">No batches have been assigned to you yet.</p>
            </CardBody>
          </Card>
        ) : (
          <div className="att-split-layout">
            <Card>
              <CardHeader title="My Batches" subtitle="Select a batch to open its roster" />
              <CardBody>
                <div className="batch-select-list">
                  {batches.map((b) => (
                    <button
                      key={b._id}
                      type="button"
                      className={`batch-select-item ${
                        String(selectedBatchId) === String(b._id) ? 'active' : ''
                      }`}
                      onClick={() => selectBatch(b._id)}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                        <strong style={{ fontSize: 'var(--text-sm)' }}>
                          {formatShortDate(b.date)}
                        </strong>
                        <Badge tone={b.status === 'scheduled' ? 'success' : 'danger'}>
                          {b.status === 'scheduled' ? 'Scheduled' : 'Cancelled'}
                        </Badge>
                      </div>
                      <div className="detail-row-sub">
                        {minutesToTime12(b.startMinutes)} – {minutesToTime12(b.endMinutes)} ·{' '}
                        {b.instrument?.name}
                      </div>
                      <div className="detail-row-sub">
                        {b.room?.code} · {(b.students || []).map((s) => s.name).join(', ')}
                      </div>
                    </button>
                  ))}
                </div>
              </CardBody>
            </Card>

            <Card>
              {loadingDetail || !batchDetail ? (
                <CardBody>
                  <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
                    <Spinner label="Loading batch roster" />
                  </div>
                </CardBody>
              ) : (
                <>
                  <CardHeader
                    title={`${batchDetail.batch.instrument?.name || 'Class'} — ${formatShortDate(batchDetail.batch.date)}`}
                    subtitle={`${minutesToTime12(batchDetail.batch.startMinutes)} – ${minutesToTime12(batchDetail.batch.endMinutes)} · ${batchDetail.batch.room?.code || ''} ${batchDetail.batch.room?.name || ''}`}
                    action={
                      <Button
                        variant="primary"
                        onClick={handleSaveAll}
                        disabled={!batchDetail.canMark || saving}
                      >
                        {saving ? (
                          <>
                            <Spinner size="sm" light label="Saving" />
                            <span>Saving…</span>
                          </>
                        ) : (
                          <>
                            <Save size={15} />
                            <span>Save Attendance</span>
                          </>
                        )}
                      </Button>
                    }
                  />
                  <CardBody className="stack-md">
                    {!batchDetail.canMark && (
                      <Alert tone="warning">{batchDetail.lockReason}</Alert>
                    )}

                    <div className="att-roster">
                      {batchDetail.roster.map((row) => {
                        const draft = draftRows[row.studentId] || { status: '', notes: '' };
                        return (
                          <div key={row.studentId} className="att-roster-card">
                            <div className="att-roster-head">
                              <div>
                                <strong>{row.name}</strong>
                                <div className="detail-row-sub">
                                  Saved: <AttendanceBadge status={row.status} />
                                  {row.correctedAt && (
                                    <span style={{ marginLeft: '0.5rem' }}>
                                      (Corrected by Admin)
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="att-status-group" role="group" aria-label={`Attendance status for ${row.name}`}>
                                {STATUS_OPTIONS.map((opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    disabled={!batchDetail.canMark || saving}
                                    className={`att-pill ${
                                      draft.status === opt ? `active-${opt}` : ''
                                    }`}
                                    onClick={() => updateDraft(row.studentId, { status: opt })}
                                  >
                                    {opt.charAt(0).toUpperCase() + opt.slice(1)}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <input
                              type="text"
                              className="input"
                              placeholder="Optional note (e.g. practiced scales, arrived late)…"
                              value={draft.notes}
                              disabled={!batchDetail.canMark || saving}
                              onChange={(e) =>
                                updateDraft(row.studentId, { notes: e.target.value })
                              }
                            />
                          </div>
                        );
                      })}
                    </div>
                  </CardBody>
                </>
              )}
            </Card>
          </div>
        )
      ) : (
        <Card>
          <div className="toolbar">
            <div className="toolbar-filters">
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontSize: 'var(--text-sm)' }}>
                <span className="text-secondary">Month</span>
                <input
                  type="month"
                  className="input"
                  style={{ width: 'auto' }}
                  value={historyMonth}
                  onChange={(e) => {
                    setLoadingHistory(true);
                    setHistoryMonth(e.target.value);
                  }}
                />
              </label>

              <select
                className="select"
                aria-label="Filter history by status"
                value={historyStatus}
                onChange={(e) => {
                  setLoadingHistory(true);
                  setHistoryStatus(e.target.value);
                }}
              >
                <option value="all">All statuses</option>
                <option value="present">Present</option>
                <option value="absent">Absent</option>
                <option value="late">Late</option>
              </select>
            </div>
            <Badge tone="neutral">{historyRecords.length} record(s)</Badge>
          </div>

          {loadingHistory ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
              <Spinner label="Loading history" />
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Student</th>
                    <th>Instrument</th>
                    <th>Room</th>
                    <th>Status</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {historyRecords.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="table-empty">
                        No attendance records found for this filter.
                      </td>
                    </tr>
                  ) : (
                    historyRecords.map((rec) => (
                      <tr key={rec._id}>
                        <td>
                          <strong>{formatShortDate(rec.classDate)}</strong>
                          {rec.startMinutes !== null && (
                            <div className="detail-row-sub">
                              {minutesToTime12(rec.startMinutes)}
                            </div>
                          )}
                        </td>
                        <td>{rec.student?.name}</td>
                        <td>{rec.instrument?.name || '—'}</td>
                        <td className="mono">{rec.room?.code || '—'}</td>
                        <td>
                          <AttendanceBadge status={rec.status} />
                          {rec.batchStatus === 'cancelled' && (
                            <div className="detail-row-sub">Batch cancelled later</div>
                          )}
                        </td>
                        <td className="text-secondary">{rec.notes || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

