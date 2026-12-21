import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LogOut, Menu, Music4, X } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { getInitials } from '../utils/time';
import { Badge } from '../components/ui';
import { PORTAL_NAV } from './portalNav';

const ROLE_TONES = {
  admin: 'accent',
  teacher: 'info',
  student: 'success',
};

export function PortalLayout({ role }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navConfig = PORTAL_NAV[role] || PORTAL_NAV.student;

  async function handleLogout() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="portal-shell">
      <div
        className={`portal-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <aside className={`portal-sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Portal navigation">
        <div className="portal-sidebar-header">
          <div className="portal-brand">
            <span className="portal-brand-mark" aria-hidden="true">
              <Music4 size={18} />
            </span>
            <span>StudioFlow</span>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
          >
            <X size={20} />
          </button>
        </div>

        <div className="portal-role-strip">
          <span>{navConfig.label}</span>
          <span>IST</span>
        </div>

        <nav className="portal-nav">
          {navConfig.items.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) => `portal-nav-link ${isActive ? 'active' : ''}`}
              >
                <span className="portal-nav-link-main">
                  <Icon size={17} aria-hidden="true" />
                  <span>{item.label}</span>
                </span>
              </NavLink>
            );
          })}
        </nav>

        <div className="portal-sidebar-footer">
          <div className="portal-user-info">
            <div className="portal-avatar" aria-hidden="true">
              {getInitials(user?.name)}
            </div>
            <div className="portal-user-meta">
              <div className="portal-user-name">{user?.name || 'User'}</div>
              <div className="portal-user-email">{user?.email || ''}</div>
            </div>
          </div>
          <button type="button" className="portal-logout-btn" onClick={handleLogout}>
            <LogOut size={14} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="portal-main">
        <header className="portal-topbar">
          <div className="portal-topbar-left">
            <button
              type="button"
              className="portal-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu size={19} />
            </button>
            <span className="portal-topbar-title">{navConfig.label}</span>
          </div>

          <div className="portal-topbar-right">
            <Badge tone={ROLE_TONES[role] || 'neutral'}>
              {role.charAt(0).toUpperCase() + role.slice(1)}
            </Badge>
            <Badge tone="neutral">IST · 3–9 PM</Badge>
          </div>
        </header>

        <main className="portal-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

