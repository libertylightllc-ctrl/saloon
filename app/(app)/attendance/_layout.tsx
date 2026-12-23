import { AllowedStack } from '@/features/auth/Allowed';

export default function AttendanceLayout() {
  return <AllowedStack cap="viewAttendance" feature="attendance" />;
}
