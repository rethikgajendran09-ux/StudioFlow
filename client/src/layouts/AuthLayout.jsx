import { Music4 } from 'lucide-react';

export function AuthLayout({ children }) {
  return (
    <div className="auth-shell">
      <aside className="auth-brand-panel">
        <div className="auth-logo">
          <span className="auth-logo-mark" aria-hidden="true">
            <Music4 size={22} />
          </span>
          <span>StudioFlow</span>
        </div>

        <div>
          <h1 className="auth-hero-title">Structured scheduling for modern music studios.</h1>
          <p className="auth-hero-copy">
            Dedicated portals for administrators, teachers, and students covering five instruments,
            independent studio rooms, availability checks, batch scheduling, and monthly attendance
            tracking.
          </p>

          <div className="auth-rules-grid">
            <div className="auth-rule-chip">
              <div className="auth-rule-value">3:00 PM – 9:00 PM</div>
              <div className="auth-rule-label">Evening studio window (IST)</div>
            </div>
            <div className="auth-rule-chip">
              <div className="auth-rule-value">Max 2 Students / Batch</div>
              <div className="auth-rule-label">Up to 4 students/teacher/day</div>
            </div>
            <div className="auth-rule-chip">
              <div className="auth-rule-value">8 Regular / Month</div>
              <div className="auth-rule-label">Per student per instrument</div>
            </div>
            <div className="auth-rule-chip">
              <div className="auth-rule-value">Live Conflict Checks</div>
              <div className="auth-rule-label">Room, teacher &amp; student availability</div>
            </div>
          </div>
        </div>

        <p className="auth-panel-footer">
          StudioFlow · Asia/Kolkata · Role-based access across Admin, Teacher &amp; Student portals
        </p>
      </aside>

      <main className="auth-form-panel">{children}</main>
    </div>
  );
}

