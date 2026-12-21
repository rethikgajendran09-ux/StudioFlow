import { useEffect, useState } from 'react';
import { getStudentOverview } from '../../api/overviewApi';
import { Alert, Badge, Card, CardBody, CardHeader, PageLoader } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { getApiErrorMessage } from '../../utils/errors';
import { minutesToTime12 } from '../../utils/time';

export function StudentDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getStudentOverview()
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, 'Failed to load student overview.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <PageLoader message="Loading your student profile…" />;

  if (error) {
    return (
      <div className="stack-md">
        <div className="page-header">
          <div>
            <h1>Student Dashboard</h1>
          </div>
        </div>
        <Alert tone="error">{error}</Alert>
      </div>
    );
  }

  const { settings } = data;

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1>Welcome, {user?.name}</h1>
          <p>Student Portal · View your classes, availability, and attendance tracking.</p>
        </div>
        <Badge tone="success">Student Account</Badge>
      </div>

      <Card>
        <CardHeader title="Studio Policies & Profile" subtitle="Loaded directly from MongoDB" />
        <CardBody>
          <div className="kv-list">
            <div className="kv-item">
              <div className="kv-label">Regular Classes / Month</div>
              <div className="kv-value">
                {settings?.regularClassesPerMonth ?? 8} per enrolled instrument
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-label">Class Hours ({settings?.timezone || 'Asia/Kolkata'})</div>
              <div className="kv-value">
                {settings
                  ? `${minutesToTime12(settings.eveningStartMinutes)} – ${minutesToTime12(settings.closingMinutes)}`
                  : '3:00 PM – 9:00 PM'}
              </div>
            </div>
            <div className="kv-item">
              <div className="kv-label">Account Email</div>
              <div className="kv-value">{user?.email || '—'}</div>
            </div>
            <div className="kv-item">
              <div className="kv-label">Phone</div>
              <div className="kv-value">{user?.phone || '—'}</div>
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

