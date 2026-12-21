import { useEffect, useState } from 'react';
import { getTeacherOverview } from '../../api/overviewApi';
import { Alert, Badge, Card, CardBody, CardHeader, PageLoader } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { getApiErrorMessage } from '../../utils/errors';
import { minutesToTime12 } from '../../utils/time';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function TeacherDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getTeacherOverview()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Failed to load teacher overview.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <PageLoader message="Loading your teacher profile…" />;

  if (error) {
    return (
      <div className="stack-md">
        <div className="page-header">
          <div>
            <h1>Teacher Dashboard</h1>
          </div>
        </div>
        <Alert tone="error">{error}</Alert>
      </div>
    );
  }

  const { profile, settings } = data;
  const workingDaysText = profile?.workingDays?.length
    ? profile.workingDays.map((d) => DAY_LABELS[d]).join(', ')
    : 'Not configured';

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>Welcome, {user?.name}</h1>
          <p>Teacher Portal · View your schedule, availability, batches, and attendance.</p>
        </div>
        <Badge tone="info">Teacher Account</Badge>
      </div>

      <Card>
        <CardHeader title="Your Teaching Profile" subtitle="Loaded directly from MongoDB" />
        <CardBody>
          <div className="kv-list">
            <div className="kv-item">
              <div className="kv-label">Assigned Instrument(s)</div>
              <div className="kv-value">
                {profile?.instruments?.length
                  ? profile.instruments.map((i) => i.name).join(', ')
                  : 'None assigned'}
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-label">Specialization</div>
              <div className="kv-value">{profile?.specialization || '—'}</div>
            </div>
            <div className="kv-item">
              <div className="kv-label">Daily Batch Limit</div>
              <div className="kv-value">
                {profile?.maxBatchesPerDay ?? settings?.teacherBatchesPerWorkingDay ?? 2} batches (max{' '}
                {profile?.maxStudentsPerDay ?? 4} students/day)
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-label">Working Days</div>
              <div className="kv-value">{workingDaysText}</div>
            </div>
            <div className="kv-item">
              <div className="kv-label">Studio Hours ({settings?.timezone || 'Asia/Kolkata'})</div>
              <div className="kv-value">
                {settings
                  ? `${minutesToTime12(settings.eveningStartMinutes)} – ${minutesToTime12(settings.closingMinutes)}`
                  : '3:00 PM – 9:00 PM'}
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-label">Experience</div>
              <div className="kv-value">{profile?.experienceYears ?? 0} years</div>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

