import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './ProtectedRoute';
import { RoleRedirect } from './RoleRedirect';
import { PortalLayout } from '../layouts/PortalLayout';
import { LoginPage } from '../pages/auth/LoginPage';
import { UnauthorizedPage } from '../pages/auth/UnauthorizedPage';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage';
import { InstrumentsPage } from '../pages/admin/InstrumentsPage';
import { RoomsPage } from '../pages/admin/RoomsPage';
import { TeachersPage } from '../pages/admin/TeachersPage';
import { StudentsPage } from '../pages/admin/StudentsPage';
import { SchedulePage } from '../pages/admin/SchedulePage';
import { AdminAttendancePage } from '../pages/admin/AdminAttendancePage';
import { TeacherDashboardPage } from '../pages/teacher/TeacherDashboardPage';
import { TeacherSchedulePage } from '../pages/teacher/TeacherSchedulePage';
import { TeacherBatchesPage } from '../pages/teacher/TeacherBatchesPage';
import { TeacherAvailabilityPage } from '../pages/teacher/TeacherAvailabilityPage';
import { TeacherAttendancePage } from '../pages/teacher/TeacherAttendancePage';
import { StudentDashboardPage } from '../pages/student/StudentDashboardPage';
import { StudentSchedulePage } from '../pages/student/StudentSchedulePage';
import { StudentAvailabilityPage } from '../pages/student/StudentAvailabilityPage';
import { StudentAttendancePage } from '../pages/student/StudentAttendancePage';

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<RoleRedirect />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />

        {/* Admin Portal */}
        <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
          <Route path="/admin" element={<PortalLayout role="admin" />}>
            <Route index element={<AdminDashboardPage />} />
            <Route path="instruments" element={<InstrumentsPage />} />
            <Route path="rooms" element={<RoomsPage />} />
            <Route path="teachers" element={<TeachersPage />} />
            <Route path="students" element={<StudentsPage />} />
            <Route path="batches" element={<SchedulePage />} />
            <Route path="attendance" element={<AdminAttendancePage />} />
          </Route>
        </Route>

        {/* Teacher Portal */}
        <Route element={<ProtectedRoute allowedRoles={['teacher']} />}>
          <Route path="/teacher" element={<PortalLayout role="teacher" />}>
            <Route index element={<TeacherDashboardPage />} />
            <Route path="schedule" element={<TeacherSchedulePage />} />
            <Route path="availability" element={<TeacherAvailabilityPage />} />
            <Route path="batches" element={<TeacherBatchesPage />} />
            <Route path="attendance" element={<TeacherAttendancePage />} />
          </Route>
        </Route>

        {/* Student Portal */}
        <Route element={<ProtectedRoute allowedRoles={['student']} />}>
          <Route path="/student" element={<PortalLayout role="student" />}>
            <Route index element={<StudentDashboardPage />} />
            <Route path="schedule" element={<StudentSchedulePage />} />
            <Route path="availability" element={<StudentAvailabilityPage />} />
            <Route path="attendance" element={<StudentAttendancePage />} />
          </Route>
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
