import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Button, Card } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';

const ROLE_HOME = {
  admin: '/admin',
  teacher: '/teacher',
  student: '/student',
};

export function UnauthorizedPage() {
  const { user, logout } = useAuth();
  const home = user ? ROLE_HOME[user.role] || '/login' : '/login';

  return (
    <div style={{ padding: '2rem', minHeight: '100svh', display: 'grid', placeItems: 'center' }}>
      <Card className="empty-panel">
        <div className="empty-icon-wrap" style={{ background: 'var(--color-danger-soft)', color: 'var(--color-danger)' }}>
          <ShieldAlert size={24} />
        </div>
        <h2>Access denied</h2>
        <p>
          Your account ({user?.role || 'guest'}) does not have permission to view this portal page.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', marginTop: '1.5rem' }}>
          <Link to={home}>
            <Button variant="primary">Go to my portal</Button>
          </Link>
          {user && (
            <Button variant="secondary" onClick={logout}>
              Sign out
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

