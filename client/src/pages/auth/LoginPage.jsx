import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { AuthLayout } from '../../layouts/AuthLayout';
import { Alert, Badge, Button, Spinner } from '../../components/ui';
import { useAuth } from '../../hooks/useAuth';
import { getHealthStatus } from '../../api/overviewApi';
import { getApiErrorMessage, getApiFieldErrors } from '../../utils/errors';

const ROLE_HOME = {
  admin: '/admin',
  teacher: '/teacher',
  student: '/student',
};

export function LoginPage() {
  const { login, isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [apiHealth, setApiHealth] = useState({ state: 'checking', connected: false });

  useEffect(() => {
    if (isAuthenticated && user) {
      navigate(ROLE_HOME[user.role] || '/', { replace: true });
    }
  }, [isAuthenticated, user, navigate]);

  useEffect(() => {
    let active = true;
    getHealthStatus()
      .then((data) => {
        if (!active) return;
        setApiHealth({
          state: data.database?.connected ? 'connected' : 'disconnected',
          connected: Boolean(data.database?.connected),
        });
      })
      .catch((err) => {
        if (!active) return;
        const dbConnected = err.response?.data?.data?.database?.connected;
        setApiHealth({
          state: dbConnected === false ? 'db_down' : 'api_down',
          connected: false,
        });
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setFieldErrors({});

    const nextFieldErrors = {};
    if (!email.trim()) nextFieldErrors.email = 'Email is required.';
    if (!password) nextFieldErrors.password = 'Password is required.';
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await login({ email: email.trim(), password });
      const requested = location.state?.from?.pathname;
      const roleHome = ROLE_HOME[signedInUser.role] || '/';
      const destination =
        requested && requested.startsWith(roleHome) ? requested : roleHome;
      navigate(destination, { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Unable to sign in. Please check your credentials.'));
      setFieldErrors(getApiFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout>
      <div className="auth-card">
        <div className="auth-card-header">
          <h2>Sign in to StudioFlow</h2>
          <p>Use your studio Admin, Teacher, or Student account credentials.</p>
        </div>

        <form onSubmit={handleSubmit} className="stack-md" noValidate>
          {error && <Alert tone="error">{error}</Alert>}

          <div className="field">
            <label htmlFor="login-email" className="field-label">
              Email address
            </label>
            <div className="input-wrap">
              <span className="input-icon" aria-hidden="true">
                <Mail size={16} />
              </span>
              <input
                id="login-email"
                type="email"
                className="input input-with-icon"
                placeholder="name@studioflow.local"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
              />
            </div>
            {fieldErrors.email && <span className="field-error">{fieldErrors.email}</span>}
          </div>

          <div className="field">
            <label htmlFor="login-password" className="field-label">
              Password
            </label>
            <div className="input-wrap">
              <span className="input-icon" aria-hidden="true">
                <Lock size={16} />
              </span>
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="input input-with-icon"
                style={{ paddingRight: '2.5rem' }}
                placeholder="Enter your password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
              />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            {fieldErrors.password && <span className="field-error">{fieldErrors.password}</span>}
          </div>

          <Button type="submit" variant="primary" fullWidth disabled={submitting}>
            {submitting ? (
              <>
                <Spinner size="sm" light label="Signing in" />
                <span>Signing in…</span>
              </>
            ) : (
              'Sign in'
            )}
          </Button>
        </form>

        <div className="auth-status-note">
          <span>API &amp; Database Status</span>
          {apiHealth.state === 'checking' && <Badge tone="neutral">Checking…</Badge>}
          {apiHealth.state === 'connected' && <Badge tone="success">Connected</Badge>}
          {apiHealth.state === 'db_down' && <Badge tone="danger">MongoDB Disconnected</Badge>}
          {apiHealth.state === 'api_down' && <Badge tone="warning">Server Offline</Badge>}
          {apiHealth.state === 'disconnected' && <Badge tone="danger">Disconnected</Badge>}
        </div>
      </div>
    </AuthLayout>
  );
}

