import { useEffect, useState } from 'react';
import { DoorOpen, GraduationCap, Music, Users } from 'lucide-react';
import { getAdminOverview } from '../../api/overviewApi';
import { Alert, Card, CardBody, CardHeader, PageLoader } from '../../components/ui';
import { getApiErrorMessage } from '../../utils/errors';
import { formatCurrencyINR, minutesToTime12 } from '../../utils/time';

export function AdminDashboardPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getAdminOverview()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Failed to load admin overview.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <PageLoader message="Loading studio overview from MongoDB…" />;

  if (error) {
    return (
      <div className="stack-md">
        <div className="page-header">
          <div>
            <h1>Admin Dashboard</h1>
            <p>Live studio foundation summary from MongoDB Atlas.</p>
          </div>
        </div>
        <Alert tone="error">{error}</Alert>
      </div>
    );
  }

  const { counts, settings, instruments, rooms } = data;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>Admin Dashboard</h1>
          <p>{settings?.studioName || 'StudioFlow'} · Live studio overview.</p>
        </div>
      </div>

      <section className="stat-grid" aria-label="Studio counts">
        <div className="stat-card">
          <div>
            <div className="stat-label">Instruments</div>
            <div className="stat-value">{counts.instruments}</div>
            <div className="stat-hint">Active offerings</div>
          </div>
          <span className="stat-icon">
            <Music size={20} />
          </span>
        </div>

        <div className="stat-card">
          <div>
            <div className="stat-label">Teachers</div>
            <div className="stat-value">{counts.teachers}</div>
            <div className="stat-hint">Max 2 batches / day each</div>
          </div>
          <span className="stat-icon">
            <GraduationCap size={20} />
          </span>
        </div>

        <div className="stat-card">
          <div>
            <div className="stat-label">Music Rooms</div>
            <div className="stat-value">{counts.rooms}</div>
            <div className="stat-hint">Independent schedules</div>
          </div>
          <span className="stat-icon">
            <DoorOpen size={20} />
          </span>
        </div>

        <div className="stat-card">
          <div>
            <div className="stat-label">Students</div>
            <div className="stat-value">{counts.students}</div>
            <div className="stat-hint">Registered accounts</div>
          </div>
          <span className="stat-icon">
            <Users size={20} />
          </span>
        </div>
      </section>

      <div className="two-col-grid">
        <Card>
          <CardHeader
            title="Seeded Instruments"
            subtitle="Manage instruments from the Instruments page"
          />
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Instrument</th>
                  <th>Duration</th>
                  <th>Classes / Mo</th>
                  <th>Default Fee</th>
                </tr>
              </thead>
              <tbody>
                {instruments.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-muted">
                      No instruments found. Run the seed script to populate initial data.
                    </td>
                  </tr>
                ) : (
                  instruments.map((inst) => (
                    <tr key={inst._id}>
                      <td>
                        <strong>{inst.name}</strong>
                      </td>
                      <td>{inst.defaultDurationMinutes} min</td>
                      <td>{inst.classesPerMonth}</td>
                      <td>{formatCurrencyINR(inst.defaultMonthlyFee)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Independent Studio Rooms"
            subtitle="Independent evening schedules (3:00 PM – 9:00 PM)"
          />
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Room</th>
                  <th>Capacity</th>
                  <th>Hours</th>
                </tr>
              </thead>
              <tbody>
                {rooms.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-muted">
                      No rooms found. Run the seed script to populate initial rooms.
                    </td>
                  </tr>
                ) : (
                  rooms.map((room) => (
                    <tr key={room._id}>
                      <td className="mono">{room.code}</td>
                      <td>
                        <strong>{room.name}</strong>
                      </td>
                      <td>{room.capacity} students</td>
                      <td>
                        {minutesToTime12(room.operatingStartMinutes)} –{' '}
                        {minutesToTime12(room.operatingEndMinutes)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      {settings && (
        <Card>
          <CardHeader
            title="Enforced Studio Rules"
            subtitle="Stored in MongoDB StudioSettings collection"
          />
          <CardBody>
            <div className="kv-list">
              <div className="kv-item">
                <div className="kv-label">Operating Window ({settings.timezone})</div>
                <div className="kv-value">
                  {minutesToTime12(settings.eveningStartMinutes)} –{' '}
                  {minutesToTime12(settings.closingMinutes)}
                </div>
              </div>
              <div className="kv-item">
                <div className="kv-label">Batch Capacity</div>
                <div className="kv-value">Max {settings.maxStudentsPerBatch} students per batch</div>
              </div>
              <div className="kv-item">
                <div className="kv-label">Teacher Daily Load</div>
                <div className="kv-value">
                  {settings.teacherBatchesPerWorkingDay} one-hour batches (max{' '}
                  {settings.teacherBatchesPerWorkingDay * settings.maxStudentsPerBatch} students/day)
                </div>
              </div>
              <div className="kv-item">
                <div className="kv-label">Monthly Class Target</div>
                <div className="kv-value">
                  {settings.regularClassesPerMonth} regular classes per student per instrument
                </div>
              </div>
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}

