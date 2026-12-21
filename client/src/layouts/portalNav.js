import {
  CalendarClock,
  CalendarDays,
  CheckSquare,
  Clock,
  DoorOpen,
  GraduationCap,
  LayoutDashboard,
  Music,
  Users,
} from 'lucide-react';

export const PORTAL_NAV = {
  admin: {
    label: 'Admin Portal',
    basePath: '/admin',
    items: [
      { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/admin/instruments', label: 'Instruments', icon: Music },
      { to: '/admin/rooms', label: 'Rooms', icon: DoorOpen },
      { to: '/admin/teachers', label: 'Teachers', icon: GraduationCap },
      { to: '/admin/students', label: 'Students', icon: Users },
      { to: '/admin/batches', label: 'Scheduling & Batches', icon: CalendarDays },
      { to: '/admin/attendance', label: 'Attendance Reports', icon: CheckSquare },
    ],
  },
  teacher: {
    label: 'Teacher Portal',
    basePath: '/teacher',
    items: [
      { to: '/teacher', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/teacher/schedule', label: 'My Schedule', icon: CalendarDays },
      { to: '/teacher/availability', label: 'Availability', icon: Clock },
      { to: '/teacher/batches', label: 'My Batches', icon: Users },
      { to: '/teacher/attendance', label: 'Attendance', icon: CheckSquare },
    ],
  },
  student: {
    label: 'Student Portal',
    basePath: '/student',
    items: [
      { to: '/student', label: 'Dashboard', icon: LayoutDashboard, end: true },
      { to: '/student/schedule', label: 'My Classes', icon: CalendarDays },
      { to: '/student/availability', label: 'Availability', icon: CalendarClock },
      { to: '/student/attendance', label: 'Attendance & Quota', icon: CheckSquare },
    ],
  },
};
