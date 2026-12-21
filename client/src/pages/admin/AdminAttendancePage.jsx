import { useEffect, useState } from 'react';
import { BarChart3, CheckSquare, Pencil, User } from 'lucide-react';
import {
  correctAdminAttendance,
  getAdminAttendanceSummary,
  getAdminStudentAttendance,
  listAdminAttendance,
} from '../../api/attendanceApi';
import { listInstruments } from '../../api/instrumentsApi';
import { listStudents } from '../../api/studentsApi';
import { listTeachers } from '../../api/teachersApi';
import { AttendanceBadge } from '../../components/attendance/AttendanceBadge';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Modal,
  PageLoader,
  Spinner,
} from '../../components/ui';
import { getApiErrorMessage } from '../../utils/errors';
import {
  formatShortDate,
  getCurrentMonthKeyIst,
  minutesToTime12,
} from '../../utils/time';

export function AdminAttendancePage() {
  const currentMonth = getCurrentMonthKeyIst();
  const [activeTab, setActiveTab] = useState('records'); // records | summary | student

  const [teachers, setTeachers] = useState([]);
  const [students, setStudents] = useState([]);
  const [instruments, setInstruments] = useState([]);
  const [loadingMeta, setLoadingMeta] = useState(true);

  const [banner, setBanner] = useState(null);

  // Records filters
  const [filterDate, setFilterDate] = useState('');
  const [filterMonth, setFilterMonth] = useState(currentMonth);
  const [filterTeacher, setFilterTeacher] = useState('');
  const [filterStudent, setFilterStudent] = useState('');
  const [filterInstrument, setFilterInstrument] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [records, setRecords] = useState([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);

  // Summary tab
  const [summaryMonth, setSummaryMonth] = useState(currentMonth);
  const [summaryInstrument, setSummaryInstrument] = useState('');
  const [summaryStudent, setSummaryStudent] = useState('');
  const [summaryData, setSummaryData] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(false);

  // Student history tab
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [studentMonth, setStudentMonth] = useState(currentMonth);
  const [studentDetail, setStudentDetail] = useState(null);
  const [loadingStudent, setLoadingStudent] = useState(false);

  // Correction modal
  const [editing, setEditing] = useState(null);
  const [editStatus, setEditStatus] = useState('present');
  const [editNotes, setEditNotes] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editError, setEditError] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      listTeachers({ status: 'all' }),
      listStudents({ status: 'all' }),
      listInstruments({ status: 'all' }),
    ])
      .then(([tRows, sRows, iRows]) => {
        if (!active) return;
        setTeachers(tRows);
        setStudents(sRows);
        setInstruments(iRows);
        if (sRows.length > 0) setSelectedStudentId(sRows[0]._id);
      })
      .catch((err) => {
        if (active) {
          setBanner({ tone: 'error', text: getApiErrorMessage(err, 'Failed to load filters.') });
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
    if (activeTab !== 'records') return undefined;
    let active = true;
    listAdminAttendance({
      date: filterDate || undefined,
      monthKey: filterDate ? undefined : filterMonth || undefined,
      teacherId: filterTeacher || undefined,
      studentId: filterStudent || undefined,
      instrumentId: filterInstrument || undefined,
      status: filterStatus,
    })
      .then((rows) => {
        if (active) setRecords(rows);
      })
      .catch((err) => {
        if (active) {
          setBanner({ tone: 'error', text: getApiErrorMessage(err, 'Failed to load attendance.') });
        }
      })
      .finally(() => {
        if (active) setLoadingRecords(false);
      });
    return () => {
      active = false;
    };
  }, [
    activeTab,
    filterDate,
    filterMonth,
    filterTeacher,
    filterStudent,
    filterInstrument,
    filterStatus,
    reloadTick,
  ]);

  useEffect(() => {
    if (activeTab !== 'summary') return undefined;
    let active = true;
    getAdminAttendanceSummary({
      monthKey: summaryMonth || undefined,
      instrumentId: summaryInstrument || undefined,
      studentId: summaryStudent || undefined,
    })
      .then((data) => {
        if (active) setSummaryData(data);
      })
      .catch((err) => {
        if (active) {
          setBanner({ tone: 'error', text: getApiErrorMessage(err, 'Failed to load summary.') });
        }
      })
      .finally(() => {
        if (active) setLoadingSummary(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, summaryMonth, summaryInstrument, summaryStudent, reloadTick]);

  useEffect(() => {
    if (activeTab !== 'student' || !selectedStudentId) return undefined;
    let active = true;
    getAdminStudentAttendance(selectedStudentId, { monthKey: studentMonth || undefined })
      .then((data) => {
        if (active) setStudentDetail(data);
      })
      .catch((err) => {
        if (active) {
          setBanner({
            tone: 'error',
            text: getApiErrorMessage(err, 'Failed to load student attendance.'),
          });
        }
      })
      .finally(() => {
        if (active) setLoadingStudent(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, selectedStudentId, studentMonth, reloadTick]);

  function openCorrection(rec) {
    setEditing(rec);
    setEditStatus(rec.status);
    setEditNotes(rec.notes || '');
    setEditReason(rec.correctionReason || '');
    setEditError('');
  }

  async function handleSaveCorrection(event) {
    event.preventDefault();
    if (!editing) return;
    setEditError('');
    setSavingEdit(true);
    try {
      await correctAdminAttendance(editing._id, {
        status: editStatus,
        notes: editNotes.trim(),
        correctionReason: editReason.trim(),
      });
      setEditing(null);
      setBanner({
        tone: 'success',
        text: 'Attendance record corrected and audit timestamp updated.',
      });
      setReloadTick((t) => t + 1);
    } catch (err) {
      setEditError(getApiErrorMessage(err, 'Unable to update attendance record.'));
    } finally {
      setSavingEdit(false);
    }
  }

  if (loadingMeta) return <PageLoader message="Loading attendance dashboard…" />;

  const presentCount = records.filter((r) => r.status === 'present').length;
  const absentCount = records.filter((r) => r.status === 'absent').length;
  const lateCount = records.filter((r) => r.status === 'late').length;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>Attendance &amp; Class Tracking</h1>
          <p>
            Review attendance across all batches, correct records, inspect individual histories, and
            monitor progress against the 8-class monthly target.
          </p>
        </div>

        <div className="tab-bar" role="tablist" aria-label="Attendance dashboard views">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'records'}
            className={`tab-btn ${activeTab === 'records' ? 'active' : ''}`}
            onClick={() => {
              setLoadingRecords(true);
              setActiveTab('records');
            }}
          >
            <CheckSquare size={14} />
            <span>Records</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'summary'}
            className={`tab-btn ${activeTab === 'summary' ? 'active' : ''}`}
            onClick={() => {
              setLoadingSummary(true);
              setActiveTab('summary');
            }}
          >
            <BarChart3 size={14} />
            <span>Monthly Summary</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'student'}
            className={`tab-btn ${activeTab === 'student' ? 'active' : ''}`}
            onClick={() => {
              setLoadingStudent(true);
              setActiveTab('student');
            }}
          >
            <User size={14} />
            <span>Student History</span>
          </button>
        </div>
      </div>

      {banner && <Alert tone={banner.tone}>{banner.text}</Alert>}

      {activeTab === 'records' && (
        <>
          <section className="stat-grid" aria-label="Attendance counts">
            <div className="stat-card">
              <div>
                <div className="stat-label">Total Records</div>
                <div className="stat-value">{records.length}</div>
              </div>
            </div>
            <div className="stat-card">
              <div>
                <div className="stat-label">Present</div>
                <div className="stat-value" style={{ color: 'var(--color-success)' }}>
                  {presentCount}
                </div>
              </div>
            </div>
            <div className="stat-card">
              <div>
                <div className="stat-label">Absent</div>
                <div className="stat-value" style={{ color: 'var(--color-danger)' }}>
                  {absentCount}
                </div>
              </div>
            </div>
            <div className="stat-card">
              <div>
                <div className="stat-label">Late</div>
                <div className="stat-value" style={{ color: 'var(--color-warning)' }}>
                  {lateCount}
                </div>
              </div>
            </div>
          </section>

          <Card>
            <div className="toolbar">
              <div className="toolbar-filters">
                <input
                  type="month"
                  className="input"
                  style={{ width: 'auto' }}
                  aria-label="Filter by month"
                  value={filterMonth}
                  onChange={(e) => {
                    setFilterDate('');
                    setLoadingRecords(true);
                    setFilterMonth(e.target.value);
                  }}
                />
                <input
                  type="date"
                  className="input"
                  style={{ width: 'auto' }}
                  aria-label="Filter by exact date"
                  value={filterDate}
                  onChange={(e) => {
                    setLoadingRecords(true);
                    setFilterDate(e.target.value);
                  }}
                />
                <select
                  className="select"
                  aria-label="Filter by teacher"
                  value={filterTeacher}
                  onChange={(e) => {
                    setLoadingRecords(true);
                    setFilterTeacher(e.target.value);
                  }}
                >
                  <option value="">All teachers</option>
                  {teachers.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.name}
                    </option>
                  ))}
                </select>
                <select
                  className="select"
                  aria-label="Filter by student"
                  value={filterStudent}
                  onChange={(e) => {
                    setLoadingRecords(true);
                    setFilterStudent(e.target.value);
                  }}
                >
                  <option value="">All students</option>
                  {students.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  className="select"
                  aria-label="Filter by instrument"
                  value={filterInstrument}
                  onChange={(e) => {
                    setLoadingRecords(true);
                    setFilterInstrument(e.target.value);
                  }}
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
                  aria-label="Filter by status"
                  value={filterStatus}
                  onChange={(e) => {
                    setLoadingRecords(true);
                    setFilterStatus(e.target.value);
                  }}
                >
                  <option value="all">All statuses</option>
                  <option value="present">Present</option>
                  <option value="absent">Absent</option>
                  <option value="late">Late</option>
                </select>
              </div>
            </div>

            {loadingRecords ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
                <Spinner label="Loading records" />
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Date &amp; Time</th>
                      <th>Student</th>
                      <th>Instrument</th>
                      <th>Teacher</th>
                      <th>Status</th>
                      <th>Notes / Audit</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {records.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="table-empty">
                          No attendance records match the current filters.
                        </td>
                      </tr>
                    ) : (
                      records.map((rec) => (
                        <tr key={rec._id}>
                          <td>
                            <strong>{formatShortDate(rec.classDate)}</strong>
                            {rec.startMinutes !== null && (
                              <div className="detail-row-sub">
                                {minutesToTime12(rec.startMinutes)}
                              </div>
                            )}
                          </td>
                          <td>
                            <strong>{rec.student?.name}</strong>
                            <div className="detail-row-sub">{rec.student?.email}</div>
                          </td>
                          <td>{rec.instrument?.name}</td>
                          <td>{rec.teacher?.name}</td>
                          <td>
                            <AttendanceBadge status={rec.status} />
                            {rec.batchStatus === 'cancelled' && (
                              <div className="detail-row-sub">Batch cancelled later</div>
                            )}
                          </td>
                          <td>
                            <div style={{ fontSize: 'var(--text-xs)' }}>{rec.notes || '—'}</div>
                            {rec.correctedAt && (
                              <div className="detail-row-sub">
                                Corrected: {rec.correctionReason || 'Admin adjustment'}
                              </div>
                            )}
                          </td>
                          <td>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openCorrection(rec)}
                              aria-label="Correct attendance"
                              title="Correct attendance"
                            >
                              <Pencil size={14} />
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {activeTab === 'summary' && (
        <Card>
          <div className="toolbar">
            <div className="toolbar-filters">
              <input
                type="month"
                className="input"
                style={{ width: 'auto' }}
                aria-label="Summary month"
                value={summaryMonth}
                onChange={(e) => {
                  setLoadingSummary(true);
                  setSummaryMonth(e.target.value);
                }}
              />
              <select
                className="select"
                aria-label="Summary student filter"
                value={summaryStudent}
                onChange={(e) => {
                  setLoadingSummary(true);
                  setSummaryStudent(e.target.value);
                }}
              >
                <option value="">All students</option>
                {students.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                className="select"
                aria-label="Summary instrument filter"
                value={summaryInstrument}
                onChange={(e) => {
                  setLoadingSummary(true);
                  setSummaryInstrument(e.target.value);
                }}
              >
                <option value="">All instruments</option>
                {instruments.map((i) => (
                  <option key={i._id} value={i._id}>
                    {i.name}
                  </option>
                ))}
              </select>
            </div>
            <Badge tone="accent">
              Monthly target: {summaryData?.monthlyTarget ?? 8} regular classes
            </Badge>
          </div>

          {loadingSummary || !summaryData ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
              <Spinner label="Loading monthly summary" />
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Instrument</th>
                    <th>Scheduled</th>
                    <th>Completed</th>
                    <th>Present</th>
                    <th>Absent</th>
                    <th>Late</th>
                    <th>Remaining (of {summaryData.monthlyTarget})</th>
                  </tr>
                </thead>
                <tbody>
                  {summaryData.summaries.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="table-empty">
                        No scheduled batches or attendance records found for {summaryData.monthKey}.
                      </td>
                    </tr>
                  ) : (
                    summaryData.summaries.map((row) => {
                      const pct = Math.min(
                        100,
                        Math.round((row.completed / Math.max(1, row.monthlyTarget)) * 100)
                      );
                      return (
                        <tr key={`${row.student._id}-${row.instrument._id}`}>
                          <td>
                            <strong>{row.student.name}</strong>
                          </td>
                          <td>{row.instrument.name}</td>
                          <td>{row.totalScheduled}</td>
                          <td>
                            <strong>{row.completed}</strong>
                            <div className="progress-track" style={{ marginTop: '4px', maxWidth: '100px' }}>
                              <div className="progress-fill" style={{ width: `${pct}%` }} />
                            </div>
                          </td>
                          <td>
                            <Badge tone="success">{row.present}</Badge>
                          </td>
                          <td>
                            <Badge tone={row.absent > 0 ? 'danger' : 'neutral'}>{row.absent}</Badge>
                          </td>
                          <td>
                            <Badge tone={row.late > 0 ? 'warning' : 'neutral'}>{row.late}</Badge>
                          </td>
                          <td>
                            <Badge tone={row.remaining === 0 ? 'success' : 'info'}>
                              {row.remaining}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {activeTab === 'student' && (
        <div className="stack-md">
          <Card>
            <div className="toolbar">
              <div className="toolbar-filters">
                <select
                  className="select"
                  aria-label="Select student"
                  value={selectedStudentId}
                  onChange={(e) => {
                    setLoadingStudent(true);
                    setSelectedStudentId(e.target.value);
                  }}
                >
                  {students.length === 0 ? (
                    <option value="">No students registered</option>
                  ) : (
                    students.map((s) => (
                      <option key={s._id} value={s._id}>
                        {s.name} ({s.email})
                      </option>
                    ))
                  )}
                </select>
                <input
                  type="month"
                  className="input"
                  style={{ width: 'auto' }}
                  aria-label="Student history month"
                  value={studentMonth}
                  onChange={(e) => {
                    setLoadingStudent(true);
                    setStudentMonth(e.target.value);
                  }}
                />
              </div>
            </div>
          </Card>

          {loadingStudent ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem' }}>
              <Spinner label="Loading student history" />
            </div>
          ) : !studentDetail ? (
            <Card>
              <CardBody>
                <p className="text-muted">Select a student to inspect their attendance history.</p>
              </CardBody>
            </Card>
          ) : (
            <>
              <div className="tracking-grid">
                {studentDetail.monthlySummary.summaries.length === 0 ? (
                  <Card>
                    <CardBody>
                      <p className="text-muted">
                        No scheduled classes or attendance recorded for {studentDetail.student.name}{' '}
                        in {studentDetail.monthlySummary.monthKey}.
                      </p>
                    </CardBody>
                  </Card>
                ) : (
                  studentDetail.monthlySummary.summaries.map((item) => {
                    const pct = Math.min(
                      100,
                      Math.round((item.completed / Math.max(1, item.monthlyTarget)) * 100)
                    );
                    return (
                      <div key={item.instrument._id} className="tracking-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <h3>{item.instrument.name}</h3>
                          <Badge tone="accent">
                            {item.completed} / {item.monthlyTarget} done
                          </Badge>
                        </div>
                        <div className="progress-track">
                          <div className="progress-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="tracking-mini-stats">
                          <div className="tracking-mini">
                            <div className="tracking-mini-val">{item.totalScheduled}</div>
                            <div className="tracking-mini-lbl">Scheduled</div>
                          </div>
                          <div className="tracking-mini">
                            <div className="tracking-mini-val" style={{ color: 'var(--color-success)' }}>
                              {item.present}
                            </div>
                            <div className="tracking-mini-lbl">Present</div>
                          </div>
                          <div className="tracking-mini">
                            <div className="tracking-mini-val" style={{ color: 'var(--color-danger)' }}>
                              {item.absent}
                            </div>
                            <div className="tracking-mini-lbl">Absent</div>
                          </div>
                          <div className="tracking-mini">
                            <div className="tracking-mini-val" style={{ color: 'var(--color-warning)' }}>
                              {item.late}
                            </div>
                            <div className="tracking-mini-lbl">Late</div>
                          </div>
                          <div className="tracking-mini">
                            <div className="tracking-mini-val">{item.completed}</div>
                            <div className="tracking-mini-lbl">Completed</div>
                          </div>
                          <div className="tracking-mini">
                            <div className="tracking-mini-val">{item.remaining}</div>
                            <div className="tracking-mini-lbl">Remaining</div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <Card>
                <CardHeader title={`History — ${studentDetail.student.name}`} />
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Instrument</th>
                        <th>Teacher</th>
                        <th>Status</th>
                        <th>Notes</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {studentDetail.records.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="table-empty">
                            No attendance records found for this month.
                          </td>
                        </tr>
                      ) : (
                        studentDetail.records.map((rec) => (
                          <tr key={rec._id}>
                            <td>
                              <strong>{formatShortDate(rec.classDate)}</strong>
                            </td>
                            <td>{rec.instrument?.name}</td>
                            <td>{rec.teacher?.name}</td>
                            <td>
                              <AttendanceBadge status={rec.status} />
                            </td>
                            <td className="text-secondary">{rec.notes || '—'}</td>
                            <td>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openCorrection(rec)}
                                title="Correct attendance"
                              >
                                <Pencil size={14} />
                              </Button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          )}
        </div>
      )}

      {/* Admin Attendance Correction Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={savingEdit ? undefined : () => setEditing(null)}
        title="Correct Attendance Record"
        subtitle={
          editing
            ? `${editing.student?.name} · ${editing.instrument?.name} · ${formatShortDate(editing.classDate)}`
            : ''
        }
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)} disabled={savingEdit}>
              Cancel
            </Button>
            <Button type="submit" form="correct-att-form" variant="primary" disabled={savingEdit}>
              {savingEdit ? (
                <>
                  <Spinner size="sm" light label="Saving" />
                  <span>Saving…</span>
                </>
              ) : (
                'Save correction'
              )}
            </Button>
          </>
        }
      >
        <form id="correct-att-form" onSubmit={handleSaveCorrection} className="stack-md">
          {editError && <Alert tone="error">{editError}</Alert>}
          <div className="field">
            <label htmlFor="corr-status" className="field-label">
              Attendance status
            </label>
            <select
              id="corr-status"
              className="select"
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value)}
              disabled={savingEdit}
            >
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="late">Late</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="corr-notes" className="field-label">
              Class notes
            </label>
            <input
              id="corr-notes"
              type="text"
              className="input"
              value={editNotes}
              onChange={(e) => setEditNotes(e.target.value)}
              disabled={savingEdit}
            />
          </div>
          <div className="field">
            <label htmlFor="corr-reason" className="field-label">
              Correction reason
            </label>
            <textarea
              id="corr-reason"
              className="textarea"
              placeholder="Explain why this record was updated…"
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              disabled={savingEdit}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}

